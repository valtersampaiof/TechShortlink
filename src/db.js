import { DatabaseSync } from 'node:sqlite';
import { randomCode } from './base62.js';

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS links (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT,
  url        TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_links_code ON links (code);
`;

export function createDb(path) {
  const raw = new DatabaseSync(path);

  raw.exec(SCHEMA);

  const insert = raw.prepare('INSERT INTO links (code, url) VALUES (?, ?)');
  const selectByCode = raw.prepare('SELECT url FROM links WHERE code = ?');

  return {
    raw, // exposto só para os testes inspecionarem o plano de consulta

    create(url) {
      const code = randomCode();
      insert.run(code, url);
      return code;
    },

    findUrl(code) {
      return selectByCode.get(code)?.url ?? null;
    },
  };
}
