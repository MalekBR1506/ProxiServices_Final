# ProxiService MCP server (read-only)

An [MCP](https://modelcontextprotocol.io) server, over stdio, that lets an AI tool read the ProxiService
API. It is a bonus task (R16).

**Rules**

- Read-only: it only calls `GET` routes of our API. It never opens the database and never writes.
- It must never be connected to the production API or database. Use your local server.
- No secret is stored here. Two environment variables, read when the program starts:
  - `PROXISERVICE_API_URL`: the API to read (default `http://localhost:3000`). Only `localhost`,
    `127.x.x.x`, `::1` and private network addresses (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`)
    are accepted; another host stops the server at start, unless `PROXISERVICE_ALLOW_ANY_HOST=1`
    (on purpose only, never for production).
  - `PROXISERVICE_TOKEN`: your login token, only for `list_bookings`. Set it in your own terminal
    when you start the server. Never write it in a file, a config, a log, a test or a message.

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

| Tool               | API route (GET only)                     | Login                      |
| ------------------ | ---------------------------------------- | -------------------------- |
| `search_providers` | `/api/categories`, then `/api/providers` | no                         |
| `get_provider`     | `/api/providers/{id}`                    | no                         |
| `list_bookings`    | `/api/bookings`                          | yes (`PROXISERVICE_TOKEN`) |

- `search_providers(category?, near?, page?)`: `category` is a slug (`plumbing`) or its French,
  English or Arabic name (`Plomberie`); it is checked against `GET /api/categories`. `near` is a
  delegation of Greater Tunis, exact spelling (`Ben Arous`), sent as the `delegation` parameter of the
  search route. Answers at most 12 providers per page, best rated first, without phone or email.
- `get_provider(id)`: the public page of one provider: bio, area, trades, services with prices,
  rating and the latest reviews (first name of the author only).
- `list_bookings(status?, page?)`: the bookings of the logged-in client or provider, 20 per page,
  optionally one of the six statuses. Each booking is short: no phone, no address, no description.
  Without a token, or with an expired one, it answers a short message and the server keeps running.

## Tests

```bash
npm test               # builds, then runs node --test on dist/__tests__
```

The tests use a fake HTTP layer: they never start the API and never touch the database.
