import { randomCode } from './base62.js';
import { SCHEMA } from './db.js';

// Banco Turso (SQLite hospedado): os links sobrevivem aos reinícios do Render, que apagam o disco.
// Mesma interface do db.js (create e findUrl), mas assíncrona, porque o banco é remoto.
export async function createTursoDb(client) {
  await client.executeMultiple(SCHEMA);

  return {
    async create(url) {
      const code = randomCode();
      await client.execute({ sql: 'INSERT INTO links (code, url) VALUES (?, ?)', args: [code, url] });
      return code;
    },

    async findUrl(code) {
      const { rows } = await client.execute({ sql: 'SELECT url FROM links WHERE code = ?', args: [code] });
      return rows[0]?.url ?? null;
    },
  };
}
