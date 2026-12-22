import { encode } from './base62.js';

// Mesma interface do src/db.js (create e findUrl), mas sobre o D1 do Cloudflare,
// onde toda consulta é assíncrona.
export function createD1Db(d1) {
  return {
    async create(url) {
      const { meta } = await d1.prepare('INSERT INTO links (url) VALUES (?)').bind(url).run();
      const id = meta.last_row_id;
      const code = encode(id);
      // shortcut: INSERT e UPDATE são duas chamadas, sem transação; se a segunda falhar sobra uma linha
      // sem código (inofensiva). Trocar por d1.batch() se isso virar problema.
      await d1.prepare('UPDATE links SET code = ? WHERE id = ?').bind(code, id).run();
      return code;
    },

    async findUrl(code) {
      const row = await d1.prepare('SELECT url FROM links WHERE code = ?').bind(code).first();
      return row?.url ?? null;
    },
  };
}
