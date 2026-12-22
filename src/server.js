import { createApp } from './app.js';
import { createDb } from './db.js';
import { LruCache } from './cache.js';
import { createRateLimiter } from './rateLimit.js';

const PORT = process.env.PORT ?? 3000;
// RENDER_EXTERNAL_URL é preenchida sozinha pelo Render com o endereço público do serviço.
const BASE_URL = process.env.BASE_URL ?? process.env.RENDER_EXTERNAL_URL ?? `http://localhost:${PORT}`;
const DB_PATH = process.env.DB_PATH ?? 'links.db';

const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = process.env;
// Import só quando há Turso: rodar local com SQLite continua sem precisar de npm install.
// Versão /web do cliente: só JavaScript, fala HTTP (a nativa não existe no Windows ARM64).
let db;
if (TURSO_DATABASE_URL) {
  const { createClient } = await import('@libsql/client/web');
  const { createTursoDb } = await import('./turso.js');
  db = await createTursoDb(createClient({ url: TURSO_DATABASE_URL, authToken: TURSO_AUTH_TOKEN }));
} else {
  db = createDb(DB_PATH);
}

const app = createApp({
  db,
  cache: new LruCache(10_000),
  baseUrl: BASE_URL,
  limiters: {
    create: createRateLimiter({ limit: 10, windowMs: 60_000 }), // criar é caro: poucas por minuto
    redirect: createRateLimiter({ limit: 120, windowMs: 60_000 }),
  },
});

app.listen(PORT, () => console.log(`Rodando em ${BASE_URL} (banco: ${TURSO_DATABASE_URL ? 'Turso' : DB_PATH})`));
