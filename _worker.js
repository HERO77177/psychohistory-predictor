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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/chat') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors() });
      if (request.method !== 'POST') return json(405, { error: { code: 'METHOD', message: 'Use POST.' } });
      return chat(request);
    }
    if (url.pathname === '/api/health') return json(200, { ok: true, models: MODELS.length });
    return env.ASSETS.fetch(request);
  }
};
