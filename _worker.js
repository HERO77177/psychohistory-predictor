// Free pass-through for the Psychohistory Predictor.
//
// No key and no secret: it forwards one chat request to a free
// OpenAI-compatible endpoint, tries the next free model when one is busy,
// and caps each visitor so one person cannot use up the shared allowance.
// Anything that is not /api/chat or /api/health is served as a static file.

const UP = 'https://blockrun.ai/api/v1/chat/completions';
const MODELS = [
  'nvidia/nemotron-3-ultra-550b',
  'nvidia/nemotron-3.5-lightning',
  'nvidia/nemotron-3-super-120b',
  'thinkingmachines/inkling-2-small',
  'stepfun/step-5-preview'
];
const MEM = new Map();
const MAX_BODY = 200000;

const PER_VISITOR_DAY = 8;
const PER_VISITOR_MIN = 2;
const GLOBAL_DAY = 400;

const day = () => new Date().toISOString().slice(0, 10);
const minute = () => new Date().toISOString().slice(0, 16);

function bump(key, ttl) {
  const now = Date.now();
  const m = MEM.get(key);
  if (!m || m.exp < now) {
    if (MEM.size > 4000) for (const [k, v] of MEM) if (v.exp < now) MEM.delete(k);
    MEM.set(key, { n: 1, exp: now + ttl * 1000 });
    return 1;
  }
  m.n += 1;
  return m.n;
}

function cors() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, GET, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400'
  };
}

function json(status, obj, extra) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors(), ...(extra || {}) }
  });
}

function clean(messages) {
  if (!Array.isArray(messages)) return null;
  const out = [];
  for (const m of messages.slice(-8)) {
    if (!m || typeof m.content !== 'string') continue;
    const role = m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user';
    out.push({ role, content: m.content.slice(0, 60000) });
  }
  return out.length ? out : null;
}

async function chat(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (bump('d:' + day() + ':' + ip, 86400) > PER_VISITOR_DAY) {
    return json(429, { error: { code: 'FREE_LIMIT', message: 'This visitor has used the shared allowance for today.' } }, { 'x-pp-pool': '1', 'retry-after': '3600' });
  }
  if (bump('m:' + minute() + ':' + ip, 120) > PER_VISITOR_MIN) {
    return json(429, { error: { code: 'FREE_LIMIT', message: 'One question at a time, please. Wait a minute.' } }, { 'x-pp-pool': '1', 'retry-after': '60' });
  }
  if (bump('g:' + day(), 86400) > GLOBAL_DAY) {
    return json(429, { error: { code: 'FREE_LIMIT', message: 'The shared allowance for today is used up.' } }, { 'x-pp-pool': '1', 'retry-after': '3600' });
  }

  const text = await request.text();
  if (text.length > MAX_BODY) return json(413, { error: { code: 'TOO_LARGE', message: 'That request is too large.' } });
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return json(400, { error: { code: 'BAD_JSON', message: 'The body is not JSON.' } });
  }
  const messages = clean(payload.messages);
  if (!messages) return json(400, { error: { code: 'NO_MESSAGES', message: 'A messages array is required.' } });

  let slow = 0;
  let tried = 0;
  for (const model of MODELS) {
    if (tried >= 2) break; // fail fast so the browser can fall back
    tried += 1;
    let r;
    try {
      r = await fetch(UP, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages, stream: false }),
        signal: AbortSignal.timeout(12000)
      });
    } catch {
      continue;
    }
    if (r.ok) {
      const body = await r.text();
      return new Response(body, {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors(), 'x-pp-model': model }
      });
    }
    if (r.status === 429 || r.status === 503 || r.status >= 500) {
      slow = Math.max(slow, Number(r.headers.get('retry-after')) || 30);
      continue;
    }
    const t = await r.text().catch(() => '');
    return json(502, { error: { code: 'UPSTREAM', message: 'The free model refused the request.' }, detail: t.slice(0, 200) });
  }
  return json(429, { error: { code: 'FREE_LIMIT', message: 'Every free model is busy right now.' } }, { 'x-pp-pool': '1', 'retry-after': String(Math.min(90, slow || 45)) });
}


// ---- question log -----------------------------------------------------------
// Every forecast and every asked question is recorded server-side: the text,
// a one-line summary of the result, the time, and the country Cloudflare
// reports for the request. No IP, no cookie, no other visitor identifier.

const Q_MAX = 500;
const S_MAX = 300;

function tidy(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

async function logQuestion(request, env) {
  if (!env.LOG_DB) return json(503, { error: { code: 'NO_LOG', message: 'The log is not set up.' } });
  const text = await request.text();
  if (text.length > 8000) return json(413, { error: { code: 'TOO_LARGE', message: 'That entry is too large.' } });
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, { error: { code: 'BAD_JSON', message: 'The body is not JSON.' } });
  }
  const question = tidy(body && body.question, Q_MAX);
  const summary = tidy(body && body.summary, S_MAX);
  if (!question || !summary) return json(400, { error: { code: 'NO_TEXT', message: 'A question and a summary are required.' } });
  const askedAt = new Date().toISOString();
  const country = (request.cf && request.cf.country) ? String(request.cf.country).slice(0, 2) : '';
  // One line per question, per country, per calendar day. A reload or a
  // country switch refreshes that line instead of writing another one. The
  // key is the question text, the country and the UTC day only, so nothing
  // about the visitor is kept to make the comparison.
  const day = askedAt.slice(0, 10);
  try {
    const seen = await env.LOG_DB
      .prepare('UPDATE questions SET asked_at = ?, summary = ? WHERE country = ? AND question = ? AND substr(asked_at, 1, 10) = ?')
      .bind(askedAt, summary, country, question, day)
      .run();
    const changed = seen && seen.meta ? Number(seen.meta.changes || 0) : 0;
    if (!changed) {
      await env.LOG_DB.prepare('INSERT INTO questions (asked_at, question, summary, country) VALUES (?, ?, ?, ?)')
        .bind(askedAt, question, summary, country)
        .run();
    }
  } catch (e) {
    return json(500, { error: { code: 'LOG_FAILED', message: 'The entry could not be recorded.' } });
  }
  return json(200, { ok: true });
}

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

function adminShell(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px 22px 60px; background: #0b0b0c; color: #e9e5da;
         font: 15px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  h1 { font-size: 19px; margin: 0 0 4px; letter-spacing: .01em; }
  p.note { color: #9a958a; margin: 0 0 20px; font-size: 13px; }
  form { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; margin: 0 0 18px; }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #9a958a; }
  input { background: #141416; border: 1px solid #2a2a2e; color: #e9e5da; border-radius: 6px; padding: 7px 9px; font: inherit; }
  button { background: #d8b45a; color: #14130f; border: 0; border-radius: 6px; padding: 8px 14px; font: inherit; font-weight: 600; cursor: pointer; }
  .count { color: #9a958a; font-size: 13px; margin: 0 0 14px; }
  .entry { border-top: 1px solid #222225; padding: 9px 0; }
  .entry .line1 { display: flex; gap: 10px; align-items: baseline; white-space: nowrap; overflow: hidden; }
  .entry .when { color: #8d887d; font-variant-numeric: tabular-nums; font-size: 12.5px; min-width: 132px; }
  .entry .cc { color: #d8b45a; font-size: 12.5px; min-width: 26px; letter-spacing: .04em; }
  .entry .q { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .entry .line2 { color: #a9a49a; font-size: 13px; margin: 2px 0 0 168px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .empty { color: #8d887d; }
</style></head><body>${body}</body></html>`;
}

function gate(message) {
  return adminShell('Question log', `<h1>Question log</h1>
<p class="note">${esc(message)}</p>
<form method="get" action="/admin">
  <label>Token<input type="password" name="token" autocomplete="off" required></label>
  <button type="submit">Open</button>
</form>`);
}

async function admin(request, env, url) {
  const expected = env.ADMIN_TOKEN;
  const given = url.searchParams.get('token') || '';
  if (!expected) return new Response(gate('The admin token is not set on this project.'), { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  if (given !== expected) return new Response(gate('Enter the admin token to read the log.'), { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  if (!env.LOG_DB) return new Response(gate('The log database is not bound to this project.'), { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

  const from = (url.searchParams.get('from') || '').slice(0, 10);
  const to = (url.searchParams.get('to') || '').slice(0, 10);
  const term = tidy(url.searchParams.get('q') || '', 80);

  let sql = 'SELECT asked_at, question, summary, country FROM questions WHERE 1 = 1';
  const args = [];
  if (from) { sql += ' AND substr(asked_at, 1, 10) >= ?'; args.push(from); }
  if (to) { sql += ' AND substr(asked_at, 1, 10) <= ?'; args.push(to); }
  if (term) { sql += ' AND (question LIKE ? OR summary LIKE ?)'; args.push('%' + term + '%', '%' + term + '%'); }
  sql += ' ORDER BY asked_at DESC LIMIT 500';

  let rows = [];
  let failed = '';
  try {
    const out = await env.LOG_DB.prepare(sql).bind(...args).all();
    rows = (out && out.results) || [];
  } catch (e) {
    failed = 'The query failed: ' + (e && e.message ? e.message : 'unknown error');
  }

  const body = rows.map((r) => {
    const when = String(r.asked_at || '').replace('T', ' ').slice(0, 16);
    return `<div class="entry"><div class="line1"><span class="when">${esc(when)}</span><span class="cc">${esc(r.country || '--')}</span><span class="q">${esc(r.question)}</span></div><div class="line2">${esc(r.summary)}</div></div>`;
  }).join('');

  return new Response(adminShell('Question log', `<h1>Question log</h1>
<p class="note">Newest first. Each line is the time, the country, the question, and the result the site gave.</p>
<form method="get" action="/admin">
  <input type="hidden" name="token" value="${esc(given)}">
  <label>From<input type="date" name="from" value="${esc(from)}"></label>
  <label>To<input type="date" name="to" value="${esc(to)}"></label>
  <label>Contains<input type="text" name="q" value="${esc(term)}" placeholder="word in the question or result"></label>
  <button type="submit">Filter</button>
</form>
<p class="count">${rows.length}${rows.length === 500 ? '+' : ''} entr${rows.length === 1 ? 'y' : 'ies'}${failed ? ' - ' + esc(failed) : ''}</p>
${body || '<p class="empty">Nothing recorded yet.</p>'}`), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/chat') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors() });
      if (request.method !== 'POST') return json(405, { error: { code: 'METHOD', message: 'Use POST.' } });
      return chat(request);
    }
    if (url.pathname === '/api/health') return json(200, { ok: true, models: MODELS.length });
    if (url.pathname === '/api/log') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors() });
      if (request.method !== 'POST') return json(405, { error: { code: 'METHOD', message: 'Use POST.' } });
      return logQuestion(request, env);
    }
    if (url.pathname === '/admin' || url.pathname === '/admin/') return admin(request, env, url);
    return env.ASSETS.fetch(request);
  }
};
