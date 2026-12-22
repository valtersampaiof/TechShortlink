import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/worker.js';

// getPlatformProxy entrega um D1 local de verdade (SQLite do miniflare), sem rede e sem conta Cloudflare.
const { env, dispose } = await getPlatformProxy({ persist: false });
after(() => dispose());

const migration = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8');
for (const statement of migration.split(';').map((s) => s.trim()).filter(Boolean)) {
  await env.DB.prepare(statement).run();
}

// Cada teste usa um IP diferente, porque o limite de requisições guarda estado entre chamadas.
const call = (path, { ip, ...init } = {}) =>
  worker.fetch(
    new Request(`https://short.test${path}`, { redirect: 'manual', ...init, headers: { 'cf-connecting-ip': ip, ...init.headers } }),
    env,
  );
const shorten = (url, ip) => call('/shorten', { ip, method: 'POST', body: JSON.stringify({ url }) });

test('cria o link e redireciona, primeiro do D1 (MISS), depois do cache (HIT)', async () => {
  const res = await shorten('https://example.com/pagina?a=1', '1.1.1.1');
  assert.equal(res.status, 201);
  const { code, shortUrl } = await res.json();
  assert.equal(shortUrl, `https://short.test/${code}`);

  const first = await call(`/${code}`, { ip: '1.1.1.1' });
  assert.equal(first.status, 302);
  assert.equal(first.headers.get('location'), 'https://example.com/pagina?a=1');
  assert.equal(first.headers.get('x-cache'), 'MISS');
  assert.equal((await call(`/${code}`, { ip: '1.1.1.1' })).headers.get('x-cache'), 'HIT');
});

test('rejeita URL inválida e esquemas perigosos', async () => {
  for (const url of ['nao-e-url', 'javascript:alert(1)', 'ftp://example.com', undefined]) {
    assert.equal((await shorten(url, '2.2.2.2')).status, 400, String(url));
  }
});

test('código inexistente retorna 404', async () => {
  assert.equal((await call('/zzzz', { ip: '3.3.3.3' })).status, 404);
});

test('rate limit devolve 429 com Retry-After na 11ª criação', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await shorten('https://a.com', '4.4.4.4')).status, 201);
  const blocked = await shorten('https://a.com', '4.4.4.4');
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
});

test('a busca por código usa o índice no D1', async () => {
  const { results } = await env.DB.prepare('EXPLAIN QUERY PLAN SELECT url FROM links WHERE code = ?').bind('abc').all();
  assert.match(results[0].detail, /USING INDEX idx_links_code/);
});
