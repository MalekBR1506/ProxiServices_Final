# ProxiService MCP server (read-only)

An [MCP](https://modelcontextprotocol.io) server, over stdio, that lets an AI tool read the ProxiService
API. It is a bonus task (R16).

**Rules**

- Read-only: it only calls `GET` routes of our API. It never opens the database and never writes.
- It must never be connected to the production API or database. Use your local server.
- No secret is stored here. The only setting is `PROXISERVICE_API_URL` (default
  `http://localhost:3000`).

## Build and run

```bash
cd mcp
npm install
npm run build          # writes dist/ (git-ignored)
npm start              # waits for an MCP client on stdin / stdout
```

Logs go to stderr: stdout is the MCP protocol.

## Try it with the inspector

```bash
npx @modelcontextprotocol/inspector node mcp/dist/index.js
```

The inspector lists the server `proxiservice` and its tools.

## Tools

| Tool               | API route (GET only)                     | Login |
| ------------------ | ---------------------------------------- | ----- |
| `search_providers` | `/api/categories`, then `/api/providers` | no    |

- `search_providers(category?, near?, page?)`: `category` is a slug (`plumbing`) or its French,
  English or Arabic name (`Plomberie`); it is checked against `GET /api/categories`. `near` is a
  delegation of Greater Tunis, exact spelling (`Ben Arous`), sent as the `delegation` parameter of the
  search route. Answers at most 12 providers per page, best rated first, without phone or email.

## Tests

```bash
npm test               # builds, then runs node --test on dist/__tests__
```

The tests use a fake HTTP layer: they never start the API and never touch the database.
