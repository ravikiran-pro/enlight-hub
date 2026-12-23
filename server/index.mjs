// Return companion service.
//
// Holds the model API key on the server so it is never shipped inside the app.
// Dependency-free: Node 18+ (global fetch). Run with `npm run server`.
//
//   ANTHROPIC_API_KEY   required for AI replies; without it the endpoint answers 503
//                       and the app uses its local companion.
//   RETURN_AI_MODEL     optional, default claude-haiku-5-5
//   PORT                optional, default 8787
//   RETURN_RATE_PER_MIN optional, default 20 requests per client per minute
//
// Request body (JSON, max 16 KB): { question, style, lessons[], practices[], patterns[] }
// Response (JSON):              { text, sourceIds[] }
//
// The service never stores request bodies. It cannot see journal entries, because
// the app does not send them.

import http from 'node:http';

const PORT = Number(process.env.PORT || 8787);
const MODEL = process.env.RETURN_AI_MODEL || 'claude-haiku-5-5';
const KEY = process.env.ANTHROPIC_API_KEY || '';
const RATE = Number(process.env.RETURN_RATE_PER_MIN || 20);
const MAX_BYTES = 16 * 1024;
const STYLES = new Set(['gentle', 'direct', 'quiet', 'comparative']);

const hits = new Map();
function allowed(ip) {
  const now = Date.now();
  const windowStart = now - 60_000;
  const list = (hits.get(ip) || []).filter((t) => t > windowStart);
  list.push(now);
  hits.set(ip, list);
  return list.length <= RATE;
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BYTES) {
        reject(Object.assign(new Error('too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function validate(body) {
  if (!body || typeof body.question !== 'string' || body.question.trim().length === 0) return 'question required';
  if (!STYLES.has(body.style)) return 'unknown style';
  for (const key of ['lessons', 'practices', 'patterns']) {
    if (!Array.isArray(body[key])) return `${key} must be an array`;
  }
  return null;
}

function buildSystemPrompt() {
  return [
    'You are Return, a private companion for noticing habits and practising a different response.',
    'Rules:',
    '- Use only the lessons and practices supplied. Never invent quotations or attribute words to a teacher.',
    '- Lessons marked with an attribution are paraphrases; say so and point to the source.',
    '- Describe patterns as observations, never as causes. Mention how many entries they came from.',
    '- Offer one concrete practice and one question. Keep the reply under 180 words.',
    '- No diagnosis, no claims of spiritual authority, no shaming. The person may reject any suggestion.',
    '- Reply in the requested style: gentle (reflect, one question), direct (name a test), quiet (very few words), comparative (two approaches side by side).',
    'Return JSON only: {"text": string, "sourceIds": string[]} where sourceIds are ids you used from the supplied lessons, practices and pattern keys.',
  ].join('\n');
}

async function companion(body) {
  const context = {
    style: body.style,
    question: body.question,
    lessons: body.lessons.slice(0, 4),
    practices: body.practices.slice(0, 4),
    patterns: body.patterns.slice(0, 3),
  };
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 500,
      system: buildSystemPrompt(),
      messages: [{ role: 'user', content: JSON.stringify(context) }],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw Object.assign(new Error(`model returned ${res.status}`), { status: 502 });
  const data = await res.json();
  const raw = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  let parsed;
  try {
    parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  } catch {
    parsed = { text: raw.trim(), sourceIds: [] };
  }
  const offered = new Set([
    ...context.lessons.map((l) => l.id),
    ...context.practices.map((p) => p.id),
    ...context.patterns.map((p) => p.key),
  ]);
  return {
    text: String(parsed.text || '').slice(0, 2000),
    sourceIds: (Array.isArray(parsed.sourceIds) ? parsed.sourceIds : []).filter((id) => offered.has(id)),
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true, aiConfigured: Boolean(KEY) });
  if (req.method !== 'POST' || req.url !== '/companion') return send(res, 404, { error: 'not found' });

  const ip = req.socket.remoteAddress || 'unknown';
  if (!allowed(ip)) return send(res, 429, { error: 'slow down' });
  if (!KEY) return send(res, 503, { error: 'AI not configured on this server' });

  try {
    const body = JSON.parse(await readBody(req));
    const problem = validate(body);
    if (problem) return send(res, 400, { error: problem });
    return send(res, 200, await companion(body));
  } catch (err) {
    const status = err.status || 500;
    return send(res, status, { error: status === 500 ? 'internal error' : err.message });
  }
});

server.listen(PORT, () => {
  console.log(`Return companion service on :${PORT} (AI ${KEY ? 'configured' : 'NOT configured: local fallback only'})`);
});
