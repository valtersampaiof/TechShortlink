// Rate limit por "janela fixa": cada chave (IP) pode fazer `limit` requisições
// dentro de cada janela de `windowMs` milissegundos.
export function createRateLimiter({ limit, windowMs }) {
  const hits = new Map(); // chave -> { count, resetAt }

  // Sem timer (o Cloudflare Workers não permite): quando o Map passa de 10 mil chaves,
  // apaga as janelas vencidas para ele não crescer para sempre.
  function sweep(now) {
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }

  return function check(key) {
    const now = Date.now();
    if (hits.size > 10_000) sweep(now);

    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count++;
    return {
      allowed: entry.count <= limit,
      retryAfter: Math.ceil((entry.resetAt - now) / 1000), // segundos até a janela abrir
    };
  };
}
