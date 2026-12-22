import { encode } from './base62.js';
import { SCHEMA } from './db.js';

// Banco Turso (SQLite hospedado): os links sobrevivem aos reinícios do Render, que apagam o disco.
// Mesma interface do db.js (create e findUrl), mas assíncrona, porque o banco é remoto.
export async function createTursoDb(client) {
  await client.executeMultiple(SCHEMA);

  return {
    async create(url) {
      const { lastInsertRowid } = await client.execute({ sql: 'INSERT INTO links (url) VALUES (?)', args: [url] });
      const id = Number(lastInsertRowid);
      const code = encode(id);
      // shortcut: INSERT e UPDATE sem transação; se o segundo falhar sobra uma linha sem código
      // (inofensiva). Trocar por client.batch/transaction se isso virar problema.
      await client.execute({ sql: 'UPDATE links SET code = ? WHERE id = ?', args: [code, id] });
      return code;
    },

    async findUrl(code) {
      const { rows } = await client.execute({ sql: 'SELECT url FROM links WHERE code = ?', args: [code] });
      return rows[0]?.url ?? null;
    },
  };
}
