# ProxiService: instructions for AI agents

ProxiService is a mobile app for local services in Greater Tunis, Tunisia. Clients find nearby
providers (plumbers, electricians, AC repair, painters, cleaners...) on a list and a map, book them,
chat with them, follow the booking and review them with photos. Providers manage their profile,
services, availability and service area, and accept or decline requests. An AI chatbot (French,
Arabic, Tunisian derja, English) finds the category and suggests the best-ranked providers.

Three people work here: Malek, Rania (database owner) and Imen. You help one of them inside their
editor. They make the commits and open the PRs.

## How to work

1. Read the task and the files you will touch. Do **only** the task you were given.
2. Tell the user in a few lines what you will change and how you will test it, then **wait for
   their OK** before editing files.
3. Implement, then run the quality gate below and fix every error.
4. If a check fails twice in a row, stop, explain what fails and what you tried, and suggest a fix.
5. Need something in a teammate's area? Say what is needed. Do not rewrite their code.
6. If something is unclear, ask. Do not guess. Ask before adding any package.

## Repository map

Monorepo. Mobile code lives in `mobile/src/`, and the `@/` alias points to `mobile/src/`. Things
marked _(planned)_ do not exist yet: check before you import them.

```
mobile/                    Expo SDK 58 + Expo Router + TypeScript, opened with Expo Go
  src/app/                 Expo Router screens: every file here is a route
  src/__tests__/           Jest tests (jest-expo). Never put tests or helpers in src/app/
  src/components/          UI kit (ui/) and feature components          (planned)
  src/lib/                 theme.ts, api.ts, auth.tsx                   (planned)
  src/i18n/                fr.json, ar.json, en.json                    (planned)
server/                    Next.js 16 App Router, used as an API only
  app/api/                 route handlers: app/api/<name>/route.ts (only health exists today)
  lib/prisma.ts            the Prisma client (one shared instance)
  lib/                     auth/, validation/, booking/, chatbot/, search/ (planned)
  prisma/                  schema.prisma and migrations/ (seed.ts is planned)
  tests/                   Vitest tests, one folder per area             (planned)
  app/generated/prisma/    generated client: git-ignored, never edit or commit it
docs/                      database.md today; design, API contract and architecture (planned)
scripts/                   strip-ai-trailers.mjs (+ tests)
.claude/skills/            the ten project skills (see "Skills")
```

Stack: Prisma 7 with MariaDB (XAMPP MySQL locally, a MariaDB container in CI), JWT (`jose`) with
`bcrypt`, Zod, Vitest on the server; i18next with RTL for Arabic, `expo-secure-store` and Reanimated
on mobile.

## Commands

```bash
# once, at the repo root: activates the git hooks (husky)
npm install

# server/   (copy .env.example to .env first; never commit .env)
npx next dev -H 0.0.0.0          # API on port 3000
npm run lint && npm run typecheck && npm test && npm run build && npm run format:check
npx prisma generate              # normally automatic: npm install runs it
npx prisma migrate dev           # apply migrations to the local database

# mobile/
npx expo start                   # scan the QR code with Expo Go (--tunnel if it cannot connect)
npx expo lint && npx tsc --noEmit && npm test && npx expo-doctor && npm run format:check
```

`npm run typecheck` runs `next typegen` first: plain `tsc` fails on a fresh clone. CI runs the same
checks (`server`, `mobile`, `no-ai-coauthors`). Node 24 LTS (see `.nvmrc`).

## Rules

- **Git:** one branch per task from the latest `develop`, named `feature/`, `fix/`, `chore/`,
  `docs/` or `test/`. Never push to `main` or `develop`. Never force-push anyone else's branch.
  Merge commits only. Details: `CONTRIBUTING.md`.
- **Commits:** Conventional Commits (`feat(api): add health route`), one logical change per commit,
  pushed after every commit. A `commit-msg` hook checks the format.
- **No AI attribution, from any tool.** No `Co-authored-by` line for an AI, no `Claude-Session`,
  `Made-with` or `Generated with ...` line in commit messages or PR descriptions. Never use
  `git commit --trailer`. Only Malek, Rania and Imen are authors. Do not start cloud agents that
  commit as a bot.
- **Secrets:** never commit `.env`, keys or tokens. Variable names go in `.env.example` with fake
  values.
- **Mobile libraries:** only libraries that work in Expo Go (for example `react-native-maps`,
  `expo-location`, `expo-image-picker`, `expo-secure-store`, local `expo-notifications`,
  Reanimated, `expo-haptics`). Install with `npx expo install` and ask first.
- **Database:** a Prisma schema change needs a migration (`npx prisma migrate dev --name <name>`)
  that Rania reviews. Roles are `CLIENT`, `PROVIDER` and `ADMIN` (nobody can register as `ADMIN`; the demo admin comes from the seed).
- **Quality:** no `@ts-ignore`, no `eslint-disable`, no skipped tests to make a check pass. TypeScript
  6 does not load `@types/*` automatically: declare types in `tsconfig.json` (`"types"`).
- **Hooks:** React Compiler is on: call every hook on its own line at the top level; never inside an
  object, array, callback, `if`, loop or after an early return; lint doesn't catch it.
- **Screens:** accessible (labels, 44 pt touch targets), safe areas, keyboard avoiding, French,
  Arabic and English with RTL for Arabic, light and dark themes.

## AI tools

The shared MCP servers (GitHub read-only, Context7, Figma) and how to connect them in Claude Code,
VS Code Copilot and Cursor are in `AI_TOOLS.md`. MCP is for reading only: commits, PRs and reviews go
through `git` and `gh`.

## Skills

Ten project skills hold the detailed how-to. They live in `.claude/skills/` (the source, used by
Claude Code) and are copied to `.github/skills/` (Copilot) and `.cursor/skills/` (Cursor). **Edit
only `.claude/skills/`, then run `bash scripts/sync-skills.sh`.** CI fails if the copies are out of
date (`bash scripts/sync-skills.sh --check`).

| Skill                    | Use it when                                                                       |
| ------------------------ | --------------------------------------------------------------------------------- |
| `proxiservice-task`      | starting, doing or finishing a tracker task                                       |
| `proxiservice-git-push`  | branching, committing, pushing, opening or updating a PR                          |
| `proxiservice-design`    | any visual work: colours, fonts, spacing, components, tab bar, sheets, dark mode  |
| `proxiservice-screen`    | building a new screen or route (structure, states, forms)                         |
| `proxiservice-motion`    | adding animation or transitions (Reanimated, sheets, reduce motion)               |
| `proxiservice-media`     | showing photos or videos, adding media files, uploads                             |
| `proxiservice-a11y-i18n` | any user-facing text, form or button (French, Arabic RTL, English, accessibility) |
| `proxiservice-charts`    | adding a chart, a stat tile or a KPI                                              |
| `proxiservice-ui-review` | before saying a UI step is done, and when reviewing a screen PR                   |
| `proxiservice-api`       | adding or changing a server route, validation, or a Prisma query                  |
