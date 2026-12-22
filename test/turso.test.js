import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { createTursoDb } from '../src/turso.js';
import { createApp } from '../src/app.js';
import { LruCache } from '../src/cache.js';
import { createRateLimiter } from '../src/rateLimit.js';

// Cliente falso com o formato do @libsql/client, sobre o SQLite do Node: o SQL roda de verdade, sem rede.
function fakeClient(sqlite) {
  return {
    executeMultiple: async (sql) => sqlite.exec(sql),
    async execute({ sql, args }) {
      if (sql.startsWith('SELECT')) return { rows: sqlite.prepare(sql).all(...args) };
      return { rows: [], lastInsertRowid: BigInt(sqlite.prepare(sql).run(...args).lastInsertRowid) };
    },
  };
}

test('Turso: cria, busca e mantém o link depois de reiniciar', async () => {
  const sqlite = new DatabaseSync(':memory:');

  const before = await createTursoDb(fakeClient(sqlite));
  const code = await before.create('https://example.com/a');
  assert.equal(code, '1');

  const after = await createTursoDb(fakeClient(sqlite)); // criar o esquema de novo não pode falhar
  assert.equal(await after.findUrl(code), 'https://example.com/a');
  assert.equal(await after.findUrl('zzz'), null);
  assert.equal(await after.create('https://example.com/b'), '2');
});

test('falha do banco responde 500 sem derrubar o servidor', async (t) => {
  t.mock.method(console, 'error', () => {});
  const fail = async () => {
    throw new Error('banco fora do ar');
  };
  const limiter = createRateLimiter({ limit: 100, windowMs: 60_000 });
  const server = createApp({
    db: { create: fail, findUrl: fail },
    cache: new LruCache(1),
    baseUrl: 'http://short.test',
    limiters: { create: limiter, redirect: limiter },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;

  const created = await fetch(`${base}/shorten`, { method: 'POST', body: '{"url":"https://a.com"}' });
  assert.equal(created.status, 500);
  assert.equal((await fetch(`${base}/1`)).status, 500);
});
