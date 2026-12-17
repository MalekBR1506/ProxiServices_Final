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

The inspector lists the server `proxiservice`. There are no tools yet (they come in the next steps).
