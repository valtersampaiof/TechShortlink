import { createD1Db } from './d1.js';
import { LruCache } from './cache.js';
import { createRateLimiter } from './rateLimit.js';
import { parseHttpUrl } from './url.js';

const MAX_BODY_BYTES = 10_000;

// Vivem na memória do "isolate" (o processo leve do Worker): valem enquanto ele estiver quente.
// shortcut: cache e limite de requisições não são compartilhados entre isolates/regiões; para limite
// global use o binding de Rate Limiting do Cloudflare.
const cache = new LruCache(1000);
const limiters = {
  create: createRateLimiter({ limit: 10, windowMs: 60_000 }),
  redirect: createRateLimiter({ limit: 120, windowMs: 60_000 }),
};

// A página, o CSS e o JS (pasta public/) são servidos pelo próprio Cloudflare antes de chegar aqui.
// Este Worker só recebe o que sobra: POST /shorten e GET /:code.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const db = createD1Db(env.DB);

    if (request.method === 'POST' && url.pathname === '/shorten') {
      return shorten(request, db, ip, url.origin);
    }

    const isRead = request.method === 'GET' || request.method === 'HEAD';
    const match = isRead && url.pathname.match(/^\/([0-9a-zA-Z]+)$/);
    if (match) {
      return redirect(db, ip, match[1]);
    }

    return json({ error: 'not found' }, 404);
  },
};

async function shorten(request, db, ip, origin) {
  const limited = checkLimit(limiters.create, ip);
  if (limited) return limited;

  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) throw new Error('body too large');
    body = JSON.parse(text);
  } catch {
    return json({ error: 'invalid JSON body' }, 400);
  }

  const url = parseHttpUrl(body?.url);
  if (!url) return json({ error: 'url must be a valid http(s) URL' }, 400);

  const code = await db.create(url);
  return json({ code, shortUrl: `${origin}/${code}` }, 201);
}

// Cache-aside, igual ao do servidor Node: tenta o cache; se falhar, busca no D1 e guarda.
async function redirect(db, ip, code) {
  const limited = checkLimit(limiters.redirect, ip);
  if (limited) return limited;

  let url = cache.get(code);
  const cacheStatus = url ? 'HIT' : 'MISS';

  if (!url) {
    url = await db.findUrl(code);
    if (!url) return json({ error: 'link not found' }, 404);
    cache.set(code, url);
  }

  // 302 (e não 301) para o navegador não guardar o redirect para sempre.
  return new Response(null, { status: 302, headers: { Location: url, 'X-Cache': cacheStatus } });
}

// Devolve a resposta 429 se o IP passou do limite, ou null se pode seguir.
function checkLimit(limiter, ip) {
  const { allowed, retryAfter } = limiter(ip);
  return allowed ? null : json({ error: 'too many requests' }, 429, { 'Retry-After': retryAfter });
}

function json(body, status, headers = {}) {
  return Response.json(body, { status, headers });
}
