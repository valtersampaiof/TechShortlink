# TechShortlink

Encurtador de links em Node.js, sem framework e sem dependências externas. Você cola um endereço longo, recebe um
código curto e, ao abrir o link curto, é redirecionado para o endereço original.

## Como rodar

Precisa do **Node.js 22.13 ou mais novo** (é a partir dele que o módulo `node:sqlite` funciona sem opção extra).
Não há nada para instalar com `npm install`.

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

## API

`POST /shorten` com o corpo `{"url": "https://exemplo.com/pagina"}`:

```json
{ "code": "1", "shortUrl": "http://localhost:3000/1" }
```

| Resposta | Quando |
| --- | --- |
| `201` | Link criado |
| `400` | Corpo que não é JSON, ou endereço que não é `http`/`https` (até 2048 caracteres) |
| `429` | Muitas requisições; o cabeçalho `Retry-After` diz quantos segundos esperar |

`GET /:code` (ou `HEAD`) responde `302` para o endereço original, ou `404` se o código não existir.

## Como funciona

- **Código curto:** é o número da linha no banco (`id`) escrito em base 62 (`0-9`, `a-z`, `A-Z`). Como o `id` nunca
  se repete, dois links nunca recebem o mesmo código.
- **Banco:** SQLite, com um índice único na coluna `code` para a busca não precisar percorrer a tabela inteira.
- **Cache:** os 10.000 links usados mais recentemente ficam na memória (LRU). O cabeçalho `X-Cache` mostra se a
  resposta veio do cache (`HIT`) ou do banco (`MISS`).
- **Limite de requisições:** por endereço IP, 10 criações e 120 redirecionamentos por minuto.
- **Redirecionamento 302:** o navegador não guarda o destino para sempre, como faria com o 301.

| Arquivo | O que faz |
| --- | --- |
| `src/server.js` | Lê as configurações e liga o servidor |
| `src/app.js` | Rotas: criar, redirecionar e servir o site |
| `src/db.js` | Banco de dados |
| `src/base62.js` | Conversão do número em código |
| `src/cache.js` | Cache LRU |
| `src/rateLimit.js` | Limite de requisições |
| `public/` | Página, estilo e script do site |
| `test/app.test.js` | Testes |

## Versão Cloudflare (Workers + D1)

Além do servidor Node, o projeto roda no Cloudflare: `src/worker.js` faz o papel do `src/app.js` e o banco é o
D1 (`src/d1.js`, esquema em `migrations/`). A pasta `public/` é servida direto pelo Cloudflare. O cache e o limite
de requisições são os mesmos módulos (`src/cache.js`, `src/rateLimit.js`), mas ficam na memória de cada Worker.
Só esta versão precisa de `npm install` (instala o `wrangler`).

```bash
npm install
npm run cf:migrate:local   # cria a tabela no D1 local (só na primeira vez)
npm run cf:dev             # abre em http://localhost:8787
```

Para publicar (precisa de uma conta gratuita no Cloudflare):

```bash
npx wrangler login
npx wrangler d1 create techshortlink   # copie o database_id impresso para o wrangler.jsonc
npm run cf:migrate                     # cria a tabela no D1 de verdade
npm run cf:deploy                      # imprime o endereço https://techshortlink.<sua-conta>.workers.dev
```

## Limitações

- O cache e o limite de requisições ficam na memória de um único processo: somem ao reiniciar e não são
  compartilhados entre vários servidores.
- Atrás de um intermediário (proxy), todos os visitantes apareceriam com o mesmo IP.
- Não há contas de usuário, prazo de validade nem exclusão de links.
