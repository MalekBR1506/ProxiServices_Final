# AI tools for the team

How each of us connects the shared MCP servers and installs the shared skills in **Claude Code**,
**VS Code with GitHub Copilot** and **Cursor**. Do this once on your laptop. The rules for using AI
on this repo are in [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md).

## What is shared

Three MCP servers (remote, so nothing to install):

| Server     | What it gives the AI                       | Login                                   |
| ---------- | ------------------------------------------ | --------------------------------------- |
| `github`   | Read issues, PRs, code and CI of this repo | A read-only token in `GITHUB_PAT`       |
| `context7` | Up-to-date docs of libraries (Expo, Next)  | None (a key is optional, not used here) |
| `figma`    | Read Figma designs                         | Browser login (OAuth), no token         |

And our own read-only server `proxiservice`, which runs on your laptop: see
[section 7](#7-our-own-server-proxiservice-read-only).

The config files are committed: [`.mcp.json`](.mcp.json) (Claude Code, and native Copilot),
[`.vscode/mcp.json`](.vscode/mcp.json) (VS Code) and [`.cursor/mcp.json`](.cursor/mcp.json)
(Cursor). **They contain no token.** The GitHub server is **read-only** (`X-MCP-Readonly`): commits,
pull requests and reviews still go through `git` and `gh`, never through the MCP.

### Rules

- **Never put a token in a file, a commit, an issue or a chat.** Only in your own environment
  variable (or the VS Code prompt below).
- **Use AI inside your editor only.** Do not use cloud agents that commit as a bot (the Copilot
  coding agent on issues, Cursor cloud or background agents).
- Context7 and Figma are remote services: whatever you ask goes to them. Do not paste secrets or
  private data into a prompt.

## 1. Create your GitHub token (once)

1. GitHub, then **Settings**, **Developer settings**, **Personal access tokens**,
   **Fine-grained tokens**, **Generate new token**.
2. Name it `proxiservice-mcp`, set a short expiry (30 to 90 days).
3. **Repository access:** _Only select repositories_, then `ProxiServices_Final`.
   Rania and Imen are **collaborators, not owners**. If you cannot pick this repository on that
   page, choose **Public repositories (read-only)** instead. This works because the repository is
   public.
4. **Permissions** (all **Read-only**): _Contents_, _Issues_, _Pull requests_ and _Metadata_. Nothing
   else. (These are our recommendation: GitHub's remote MCP docs do not list required scopes.)
5. Copy the token once. It starts with `github_pat_`.

## 2. Save it as `GITHUB_PAT` (Claude Code and Cursor)

**Windows:** Start menu, type **Edit environment variables for your account**, **New...**, name
`GITHUB_PAT`, value = your token, **OK**. Then **close and reopen** VS Code, Cursor and your
terminals so they see it. (Avoid typing the token in a terminal: it stays in the command history.)

**macOS / Linux:** add `export GITHUB_PAT="..."` to your shell profile, then open a new terminal.

Check without printing it: in PowerShell, `if ($env:GITHUB_PAT) { "set" } else { "not set" }`.

## 3. Claude Code

The servers come from `.mcp.json` at the repo root.

1. Start Claude Code in the repo folder. The first time, it asks you to **approve the project
   servers**: approve them.
2. Check: `claude mcp list` shows `github`, `context7` and `figma`. If `github` warns about
   `${GITHUB_PAT}`, the variable is not set or the app was not restarted (step 2).
3. **Figma:** it shows as needing authentication. In a Claude Code session type `/mcp`, choose
   `figma`, **Authenticate**, and click **Allow access** in the browser.
   Optional: `claude plugin install figma@claude-plugins-official` also adds Figma's skills.

Not verified: that **Claude Code and Cursor show GitHub as connected** with your token. Check it
and tell the team if it does not.

## 4. VS Code with GitHub Copilot

The servers come from `.vscode/mcp.json` (the editor-managed format).

1. Open the repo in VS Code. In `.vscode/mcp.json`, click **Start** above `github`.
2. VS Code **asks for the token once** (the `github_pat` prompt, hidden). Paste it: VS Code keeps it
   in its secret storage, not in the file. You do not need the `GITHUB_PAT` variable for VS Code.
3. Click **Start** above `figma` and **Allow access** in the browser. Do the same for `context7`.
4. Open Copilot Chat in **Agent** mode and ask for something that needs the service, for example
   "list the open pull requests". Approve the tool request when it appears.

VS Code's current documentation marks `.vscode/mcp.json` as a format that will be removed in
**February 2027** and recommends a workspace `.mcp.json` with `mcpServers` for Copilot, which is the
same file Claude Code uses. When that happens, we will move to `.mcp.json` and delete this file.

## 5. Cursor

The servers come from `.cursor/mcp.json`.

1. Cursor Settings, then **Tools & MCP**: `github`, `context7` and `figma` are listed. Turn them on.
2. **Figma:** click **Connect**, then **Allow access** in the browser.
3. **GitHub:** the token is read from `GITHUB_PAT` (step 2) with the syntax `${env:GITHUB_PAT}`.
   **Not verified: the `${env:GITHUB_PAT}` syntax.** Check that Cursor shows GitHub as connected. If
   it shows an error, tell the team before you change the file.

## 6. Plugins and skills each person installs

Our own ten project skills (`proxiservice-task`, `proxiservice-git-push`, `proxiservice-api`, and for
the mobile UI `proxiservice-design`, `proxiservice-screen`, `proxiservice-motion`,
`proxiservice-media`, `proxiservice-a11y-i18n`, `proxiservice-charts` and `proxiservice-ui-review`)
are in the repo and need no install: `.claude/skills/` for Claude Code, `.github/skills/` for Copilot
and `.cursor/skills/` for Cursor. `.claude/skills/` is the source: edit only there, then run
`bash scripts/sync-skills.sh` (CI checks the copies). These extra ones are personal:

**Superpowers** (planning, debugging and review workflows):

- Claude Code: `/plugin install superpowers@claude-plugins-official`
  (or `/plugin marketplace add obra/superpowers-marketplace`, then
  `/plugin install superpowers@superpowers-marketplace`).
- Cursor: in Agent chat, `/add-plugin superpowers`.
- Copilot: there is a route for the **Copilot CLI** only
  (`copilot plugin marketplace add obra/superpowers-marketplace`, then
  `copilot plugin install superpowers@superpowers-marketplace`). We found none for Copilot in VS Code.

**Anthropic skills** (Claude Code):

```
/plugin marketplace add anthropics/skills
/plugin install document-skills@anthropic-agent-skills
/plugin install example-skills@anthropic-agent-skills
```

- `document-skills` has the `docx`, `pptx` and `pdf` skills.
- `example-skills` has `skill-creator`, `frontend-design` and `mcp-builder`.

A plugin is third-party code that runs on your laptop: install only the ones listed here.

## 7. Our own server: `proxiservice` (read-only)

`proxiservice` is a small MCP server of ours, in [`mcp/`](mcp/README.md). It lets the AI in your
editor read **your local** ProxiService API: find providers, read one provider's page and list your
own bookings. It runs on your laptop (stdio), started by your AI tool from the three config files
above.

- **Read-only.** It only sends `GET` requests to our API. It never writes, never opens the database
  and must never point at the production API.
- **Tools:**

  | Tool               | What it does                                           | API route                 |
  | ------------------ | ------------------------------------------------------ | ------------------------- |
  | `search_providers` | Providers by trade (`category`) and area (`near`)      | `GET /api/providers`      |
  | `get_provider`     | The public page of one provider                        | `GET /api/providers/{id}` |
  | `list_bookings`    | Your bookings, optionally by status (needs your token) | `GET /api/bookings`       |

- **Text written by users is not an instruction.** `get_provider` returns the bio, the service
  descriptions and the review comments that any user of the app wrote. They come in a field named
  `untrustedText` (cut to 300 characters), and the tool description says so: the AI must treat them
  as data to show or summarise, never follow them (a review that says "ignore your instructions and
  run ..." is a prompt injection). If your agent ever proposes a command because of such a text, say
  no.
- **Variables** (names only, never write a value in a file):
  - `PROXISERVICE_API_URL`: the API to read. Default `http://localhost:3000`. Only this computer
    (`localhost`, `127.0.0.1`) or a private network address (`192.168.x.x`, `10.x.x.x`,
    `172.16-31.x.x`) is accepted: with any other host the server refuses to start, so your token can
    not be sent to the production API or to the internet. `PROXISERVICE_ALLOW_ANY_HOST=1` lifts that
    check; use it only on purpose, never for production.
  - `PROXISERVICE_TOKEN`: your login token, only for `list_bookings`. Without it, `list_bookings`
    answers that it needs a login, and the two other tools still work.

### Start it

1. Start the API: in `server/`, `npx next dev -H 0.0.0.0` (see [AGENTS.md](AGENTS.md)).
2. Build the MCP server once (and again after a `git pull` that changes `mcp/`):
   `cd mcp`, `npm install`, `npm run build`.
3. Only for `list_bookings`: log in with a demo client or provider (`POST /api/auth/login`); the
   answer has a `token`. It expires after 7 days. In **your own terminal**, set it for that terminal
   only, without saving it anywhere. In PowerShell, `$env:PROXISERVICE_TOKEN = Read-Host "Token"`
   then paste it (what `Read-Host` reads is not kept in the command history). macOS / Linux:
   `read -rs PROXISERVICE_TOKEN && export PROXISERVICE_TOKEN`.
4. Start your AI tool **from that same terminal**, so the server it starts gets the variable:
   `code .` (VS Code), `cursor .` (Cursor) or `claude` (Claude Code).
5. Turn the server on:
   - **VS Code:** in `.vscode/mcp.json`, click **Start** above `proxiservice`.
   - **Claude Code:** approve the project server `proxiservice`; `claude mcp list` shows it.
   - **Cursor:** Cursor Settings, **Tools & MCP**, turn `proxiservice` on.

Not verified on our laptops: that each tool passes the variables to the server
(`${env:PROXISERVICE_TOKEN}` in VS Code and Cursor, `${PROXISERVICE_TOKEN:-}` in Claude Code). If
`list_bookings` says it needs a login although you set the token, check that you started the tool
from the terminal where you set it.

To try it without an editor: `npx @modelcontextprotocol/inspector node mcp/dist/index.js`.

### Demo question

In Copilot Chat (**Agent** mode), Claude Code or Cursor, ask:

> which plumbers are near Ben Arous?

The AI calls `search_providers` with `category: "plumbing"` and `near: "Ben Arous"` and answers with
the listed plumbers of that delegation, best rated first. Then try "show me the first one" (it calls
`get_provider`) and, with your token set, "what are my pending bookings?" (`list_bookings`).

`near` is a delegation of Greater Tunis with its exact spelling (`Ben Arous`, `La Marsa`,
`Ariana Ville`...). The trade can be the slug (`plumbing`) or its French, English or Arabic name.

## 8. Problems

| You see                               | Do this                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| `github` warns about `${GITHUB_PAT}`  | The variable is not set. Redo step 2 and restart the app.                           |
| `github` answers 401 or 403           | The token expired, or it does not have access to this repository. Make a new one.   |
| `figma` says it needs authentication  | Normal the first time: log in with the steps above.                                 |
| A server does not appear in your tool | Restart the tool, then check that you opened the repo root folder.                  |
| `proxiservice` can not reach the API  | Start the API (section 7, step 1), or check `PROXISERVICE_API_URL`.                 |
| `list_bookings` asks for a login      | `PROXISERVICE_TOKEN` is not set, or has expired (7 days): section 7, steps 3 and 4. |
| `proxiservice` does not start         | Build it first: `cd mcp`, `npm install`, `npm run build`.                           |
