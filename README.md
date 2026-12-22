# TechShortlink

Encurtador de links em Node.js, sem framework. Você cola um endereço longo, recebe um
código curto e, ao abrir o link curto, é redirecionado para o endereço original.

## Como rodar

Precisa do **Node.js 22.13 ou mais novo** (é a partir dele que o módulo `node:sqlite` funciona sem opção extra).
Para rodar com o SQLite local não há nada para instalar; o Turso e os testes precisam de `npm install`.

```bash
npm start        # abre em http://localhost:3000
npm test         # roda os testes automáticos
```

O Node pode mostrar o aviso `SQLite is an experimental feature`. É esperado: o módulo de SQLite do próprio Node
ainda é marcado como experimental.

### Configurações (opcionais)

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `PORT` | `3000` | Porta do servidor |
| `BASE_URL` | `http://localhost:PORT` | Endereço usado para montar o link curto |
| `DB_PATH` | `links.db` | Arquivo do banco de dados |
| `TURSO_DATABASE_URL` | (vazio) | Se preenchida, usa o Turso no lugar do arquivo |
| `TURSO_AUTH_TOKEN` | (vazio) | Token de acesso ao banco do Turso |

## Turso no Render

O plano grátis do Render apaga o disco a cada reinício, então o `links.db` some. Para guardar os links:

1. Crie o banco em [turso.tech](https://turso.tech) e copie a URL (`libsql://...`) e um token.
2. No Render, em **Environment**, preencha `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`.
3. Faça o deploy. A tabela é criada sozinha e o log mostra `(banco: Turso)`.

## API

`POST /shorten` com o corpo `{"url": "https://exemplo.com/pagina"}`:

```json
{ "code": "k7Qm2x", "shortUrl": "http://localhost:3000/k7Qm2x" }
```

| Resposta | Quando |
| --- | --- |
| `201` | Link criado |
| `400` | Corpo que não é JSON, ou endereço que não é `http`/`https` (até 2048 caracteres) |
| `429` | Muitas requisições; o cabeçalho `Retry-After` diz quantos segundos esperar |

`GET /:code` (ou `HEAD`) responde `302` para o endereço original, ou `404` se o código não existir.

## Como funciona

- **Código curto:** 6 letras e números sorteados (`0-9`, `a-z`, `A-Z`), por exemplo `k7Qm2x`. Não é sequencial,
  então ninguém descobre os links dos outros contando. Um índice único no banco impede dois links iguais.
- **Banco:** SQLite, com um índice único na coluna `code` para a busca não precisar percorrer a tabela inteira.
- **Cache:** os 10.000 links usados mais recentemente ficam na memória (LRU). O cabeçalho `X-Cache` mostra se a
  resposta veio do cache (`HIT`) ou do banco (`MISS`).
- **Limite de requisições:** por endereço IP, 10 criações e 120 redirecionamentos por minuto.
- **Redirecionamento 302:** o navegador não guarda o destino para sempre, como faria com o 301.

| Arquivo | O que faz |
| --- | --- |
| `src/server.js` | Lê as configurações e liga o servidor |
| `src/app.js` | Rotas: criar, redirecionar e servir o site |
| `src/db.js` | Banco de dados (SQLite local) |
| `src/turso.js` | Banco de dados (Turso) |
| `src/base62.js` | Sorteio do código curto |
| `src/cache.js` | Cache LRU |
| `src/rateLimit.js` | Limite de requisições |
| `public/` | Página, estilo e script do site |
| `test/app.test.js` | Testes |

## Limitações

- O cache e o limite de requisições ficam na memória de um único processo: somem ao reiniciar e não são
  compartilhados entre vários servidores.
- Atrás de um intermediário (proxy), todos os visitantes apareceriam com o mesmo IP.
- Não há contas de usuário, prazo de validade nem exclusão de links.
