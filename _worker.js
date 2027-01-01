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
  // Everything below describes the query, never the person.
  const kind = body && body.kind === 'forecast' ? 'forecast' : body && body.kind === 'question' ? 'question' : '';
  const subject = tidy(body && body.subject, 80);
  const horizon = tidy(body && body.horizon, 40);
  const range = tidy(body && body.range, 40);
  const path = body && body.path === 'free' ? 'free' : body && body.path === 'own key' ? 'own key' : '';
  const lowTrust = body && (body.lowTrust === 1 || body.lowTrust === '1' || body.lowTrust === true) ? 1 : 0;
  // One line per question, per country, per calendar day. A reload or a
  // country switch refreshes that line instead of writing another one. The
  // key is the question text, the country and the UTC day only, so nothing
  // about the visitor is kept to make the comparison.
  const day = askedAt.slice(0, 10);
  try {
    const seen = await env.LOG_DB
      .prepare('UPDATE questions SET asked_at = ?, summary = ?, kind = ?, subject = ?, horizon = ?, range = ?, path = ?, low_trust = ? WHERE country = ? AND question = ? AND substr(asked_at, 1, 10) = ?')
      .bind(askedAt, summary, kind, subject, horizon, range, path, lowTrust, country, question, day)
      .run();
    const changed = seen && seen.meta ? Number(seen.meta.changes || 0) : 0;
    if (!changed) {
      await env.LOG_DB.prepare('INSERT INTO questions (asked_at, question, summary, country, kind, subject, horizon, range, path, low_trust) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(askedAt, question, summary, country, kind, subject, horizon, range, path, lowTrust)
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
  :root { color-scheme: dark; --ink:#e9e5da; --dim:#9a958a; --faint:#8d887d; --gold:#d8b45a; --line:#232326; --card:#121214; }
  * { box-sizing: border-box; }
  body { margin:0; padding:30px 22px 70px; background:#0b0b0c; color:var(--ink);
         font:15px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .wrap { max-width: 1080px; margin: 0 auto; }
  h1 { font-size:20px; margin:0 0 6px; letter-spacing:.01em; }
  p.note { color:var(--dim); margin:0 0 22px; font-size:13px; }
  form.filters { display:flex; gap:12px; flex-wrap:wrap; align-items:flex-end; margin:0 0 8px;
                 padding:14px; background:var(--card); border:1px solid var(--line); border-radius:10px; }
  label { display:flex; flex-direction:column; gap:5px; font-size:12px; color:var(--dim); letter-spacing:.02em; }
  input { background:#0e0e10; border:1px solid #2a2a2e; color:var(--ink); border-radius:7px; padding:8px 10px; font:inherit; }
  input:focus { outline:2px solid rgba(216,180,90,.35); outline-offset:1px; }
  button, a.btn { background:var(--gold); color:#14130f; border:0; border-radius:7px; padding:9px 15px;
                  font:inherit; font-weight:600; cursor:pointer; text-decoration:none; display:inline-block; }
  a.btn.ghost { background:transparent; color:var(--gold); border:1px solid rgba(216,180,90,.45); font-weight:500; }
  .bar { display:flex; align-items:center; justify-content:space-between; gap:14px; margin:18px 0 6px; flex-wrap:wrap; }
  .count { color:var(--dim); font-size:13px; margin:0; }
  .entry { display:grid; grid-template-columns:22px 104px minmax(0,1fr) 178px; gap:6px 16px; align-items:start;
           padding:14px 4px 16px; border-top:1px solid var(--line); }
  .entry input.pick { margin-top:4px; width:15px; height:15px; accent-color:var(--gold); cursor:pointer; }
  .res { text-align:right; }
  .res .pct { display:block; font-size:23px; font-weight:700; line-height:1.05; color:var(--gold); letter-spacing:-.01em; }
  .res .rest { display:block; color:var(--dim); font-size:12.5px; margin-top:3px; }
  .res .tag { display:inline-block; margin-left:6px; padding:0 6px; border-radius:999px; border:1px solid rgba(216,180,90,.35); color:var(--gold); font-size:10.5px; letter-spacing:.03em; }
  .acts { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
  .selall { flex-direction:row; align-items:center; gap:7px; color:var(--dim); font-size:13px; }
  .selall input { accent-color:var(--gold); }
  a.btn[aria-disabled="true"] { opacity:.45; pointer-events:none; }
  .entry:last-of-type { border-bottom:1px solid var(--line); }
  .entry .meta { display:flex; flex-direction:column; gap:3px; font-size:12.5px; color:var(--faint); }
  .entry .when { font-variant-numeric:tabular-nums; }
  .entry .cc { color:var(--gold); letter-spacing:.08em; font-size:11.5px; }
  .entry .q { font-size:15.5px; line-height:1.4; word-break:break-word; }
  .meta2 { margin:5px 0 0; font-size:11.5px; color:var(--faint); letter-spacing:.02em; }
  .meta2 .dot { color:#4a4a4e; margin:0 5px; }
  .entry .res { color:var(--dim); font-size:13.5px; margin:3px 0 0; }
  .entry .res b { color:var(--gold); font-size:15px; font-weight:650; margin-right:2px; }
  .entry .res .tag { display:inline-block; margin-left:8px; padding:1px 7px; border-radius:999px;
                     border:1px solid rgba(216,180,90,.35); color:var(--gold); font-size:11px; letter-spacing:.03em; }
  .entry .x { display:inline-block; margin-top:9px; font-size:11.5px; color:var(--faint); text-decoration:none; border-bottom:1px dotted var(--faint); white-space:nowrap; }
  .entry .x:hover { color:var(--gold); border-color:var(--gold); }
  .empty { color:var(--faint); padding:22px 4px; }
  @media (max-width: 760px) {
    .entry { grid-template-columns:22px minmax(0,1fr) auto; }
    .entry .meta { flex-direction:row; gap:10px; }
    .entry .q { grid-column:2 / -1; }
    .res { grid-column:2 / -1; text-align:left; display:flex; align-items:baseline; gap:10px; flex-wrap:wrap; }
    .res .pct { display:inline; font-size:19px; }
  }
</style></head><body><div class="wrap">${body}</div></body></html>`;
}

function gate(message) {
  return adminShell('Question log', `<h1>Question log</h1>
<p class="note">${esc(message)}</p>
<form class="filters" method="get" action="/admin">
  <label>Token<input type="password" name="token" autocomplete="off" required></label>
  <button type="submit">Open</button>
</form>`);
}

const csvCell = (v) => {
  const t = String(v == null ? '' : v);
  return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};

function logQuery(url, withId) {
  const from = (url.searchParams.get('from') || '').slice(0, 10);
  const to = (url.searchParams.get('to') || '').slice(0, 10);
  const term = tidy(url.searchParams.get('q') || '', 80);
  const id = withId ? (url.searchParams.get('id') || '').replace(/[^0-9]/g, '') : '';
  const ids = withId
    ? (url.searchParams.get('ids') || '').split(',').map((v) => v.replace(/[^0-9]/g, '')).filter(Boolean).slice(0, 500)
    : [];
  let sql = 'SELECT id, asked_at, question, summary, country, kind, subject, horizon, range, path, low_trust FROM questions WHERE 1 = 1';
  const args = [];
  const only = id ? [id] : ids;
  if (only.length) {
    sql += ' AND id IN (' + only.map(() => '?').join(',') + ')';
    for (const v of only) args.push(Number(v));
  } else {
    if (from) { sql += ' AND substr(asked_at, 1, 10) >= ?'; args.push(from); }
    if (to) { sql += ' AND substr(asked_at, 1, 10) <= ?'; args.push(to); }
    if (term) { sql += ' AND (question LIKE ? OR summary LIKE ?)'; args.push('%' + term + '%', '%' + term + '%'); }
  }
  sql += ' ORDER BY asked_at DESC LIMIT 500';
  return { sql, args, from, to, term, id, ids };
}


function metaLine(r) {
  const bits = [];
  if (r.kind === 'forecast') bits.push('country forecast');
  else if (r.kind === 'question') bits.push('question');
  if (r.subject) bits.push(esc(r.subject));
  if (r.horizon) bits.push(esc(r.horizon));
  if (r.range) bits.push(esc(r.range));
  if (r.path) bits.push(esc(r.path));
  if (Number(r.low_trust)) bits.push('low trust');
  return bits.join(' <span class="dot">·</span> ');
}

function resultHtml(summary) {
  const m = /^([0-9]+(?:\.[0-9]+)?%)\s*(.*)$/.exec(String(summary || ''));
  if (!m) return `<span class="rest">${esc(summary)}</span>`;
  const tail = m[2];
  const tagMatch = /\s*\(([^)]+)\)\s*$/.exec(tail);
  const rest = tagMatch ? tail.slice(0, tagMatch.index) : tail;
  const tag = tagMatch ? `<span class="tag">${esc(tagMatch[1])}</span>` : '';
  return `<span class="pct">${esc(m[1])}</span><span class="rest">${esc(rest)}${tag}</span>`;
}

async function admin(request, env, url) {
  const expected = env.ADMIN_TOKEN;
  const given = url.searchParams.get('token') || '';
  const headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };
  if (!expected) return new Response(gate('The admin token is not set on this project.'), { status: 503, headers });
  if (given !== expected) return new Response(gate('Enter the admin token to read the log.'), { status: 401, headers });
  if (!env.LOG_DB) return new Response(gate('The log database is not bound to this project.'), { status: 503, headers });

  const { sql, args, from, to, term } = logQuery(url, false);
  let rows = [];
  let failed = '';
  try {
    const out = await env.LOG_DB.prepare(sql).bind(...args).all();
    rows = (out && out.results) || [];
  } catch (e) {
    failed = 'The query failed: ' + (e && e.message ? e.message : 'unknown error');
  }

  const qs = (extra) => {
    const p = new URLSearchParams();
    p.set('token', given);
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    if (term) p.set('q', term);
    for (const [k, v] of Object.entries(extra || {})) p.set(k, v);
    return p.toString();
  };

  const body = rows.map((r) => {
    const when = String(r.asked_at || '').replace('T', ' ').slice(0, 16);
    return `<div class="entry">
      <input class="pick" type="checkbox" name="pick" value="${esc(r.id)}" aria-label="Select this entry">
      <div class="meta"><span class="when">${esc(when)}</span><span class="cc">${esc(r.country || '--')}</span></div>
      <div class="q">${esc(r.question)}<p class="meta2">${metaLine(r)}</p></div>
      <div class="res">${resultHtml(r.summary)}<a class="x" href="/admin.csv?${qs({ id: String(r.id) })}">CSV</a></div>
    </div>`;
  }).join('');

  return new Response(adminShell('Question log', `<h1>Question log</h1>
<p class="note">Newest first. The time and country on the left, the question and the result it gave beside it.</p>
<form class="filters" method="get" action="/admin">
  <input type="hidden" name="token" value="${esc(given)}">
  <label>From<input type="date" name="from" value="${esc(from)}"></label>
  <label>To<input type="date" name="to" value="${esc(to)}"></label>
  <label>Contains<input type="text" name="q" value="${esc(term)}" placeholder="word in the question or result"></label>
  <button type="submit">Filter</button>
</form>
<div class="bar">
  <p class="count">${rows.length}${rows.length === 500 ? '+' : ''} entr${rows.length === 1 ? 'y' : 'ies'}${failed ? ' - ' + esc(failed) : ''}</p>
  <div class="acts">
    <label class="selall"><input type="checkbox" id="pickall"> Select all</label>
    <a class="btn" id="exportpicked" aria-disabled="true" href="#">Export selected</a>
    <a class="btn ghost" href="/admin.csv?${qs({})}">Export all shown</a>
  </div>
</div>
${body || '<p class="empty">Nothing recorded yet.</p>'}
<script>
  (function () {
    var all = document.getElementById('pickall');
    var out = document.getElementById('exportpicked');
    var base = ${JSON.stringify('/admin.csv?' + qs({}))};
    function picked() {
      return Array.prototype.slice.call(document.querySelectorAll('input.pick:checked')).map(function (b) { return b.value; });
    }
    function refresh() {
      var ids = picked();
      if (ids.length) {
        out.href = '/admin.csv?token=' + encodeURIComponent(${JSON.stringify(given)}) + '&ids=' + ids.join(',');
        out.removeAttribute('aria-disabled');
      } else {
        out.href = '#';
        out.setAttribute('aria-disabled', 'true');
      }
      if (all) all.checked = ids.length > 0 && ids.length === document.querySelectorAll('input.pick').length;
    }
    if (all) all.addEventListener('change', function () {
      document.querySelectorAll('input.pick').forEach(function (b) { b.checked = all.checked; });
      refresh();
    });
    document.querySelectorAll('input.pick').forEach(function (b) { b.addEventListener('change', refresh); });
    refresh();
  })();
</script>`), { status: 200, headers });
}

async function adminCsv(request, env, url) {
  const expected = env.ADMIN_TOKEN;
  const given = url.searchParams.get('token') || '';
  if (!expected) return json(503, { error: { code: 'NO_TOKEN', message: 'The admin token is not set.' } });
  if (given !== expected) return json(401, { error: { code: 'BAD_TOKEN', message: 'The token is wrong.' } });
  if (!env.LOG_DB) return json(503, { error: { code: 'NO_LOG', message: 'The log database is not bound.' } });

  const { sql, args, id } = logQuery(url, true);
  let rows = [];
  try {
    const out = await env.LOG_DB.prepare(sql).bind(...args).all();
    rows = (out && out.results) || [];
  } catch (e) {
    return json(500, { error: { code: 'QUERY_FAILED', message: e && e.message ? e.message : 'The query failed.' } });
  }

  const lines = ['asked_at,question,summary,country,kind,subject,horizon,range,path,low_trust'].concat(
    rows.map((r) => [r.asked_at, r.question, r.summary, r.country, r.kind, r.subject, r.horizon, r.range, r.path, r.low_trust].map(csvCell).join(','))
  );
  const stamp = new Date().toISOString().slice(0, 10);
  const name = id ? `psychohistory-entry-${id}.csv` : `psychohistory-log-${stamp}.csv`;
  return new Response(lines.join('\r\n') + '\r\n', {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer'
    }
  });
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
    if (url.pathname === '/admin.csv') return adminCsv(request, env, url);
    if (url.pathname === '/admin' || url.pathname === '/admin/') return admin(request, env, url);
    return env.ASSETS.fetch(request);
  }
};
