# ProxiService: instructions for GitHub Copilot

ProxiService is a mobile app (Expo + Expo Router + TypeScript, opened with Expo Go) for local services
in Greater Tunis, backed by a Next.js API (`server/`, App Router, API only) with Prisma and MariaDB.
Full rules: `AGENTS.md` and `CONTRIBUTING.md`. Use Copilot **inside the editor only**: the developer
makes every commit. Do not use the Copilot coding agent or any cloud agent.

## Where things are

- `mobile/src/app/` screens (every file is a route), `mobile/src/components/`, `mobile/src/lib/`,
  `mobile/src/i18n/`. The `@/` alias points to `mobile/src/`. Tests go in `mobile/src/__tests__/`,
  never in `src/app/`.
- `server/app/api/<name>/route.ts` route handlers, `server/lib/` helpers, `server/lib/prisma.ts` the
  Prisma client, `server/prisma/` schema and migrations, `server/tests/` Vitest tests.
- Some folders are still planned: check a file exists before you import it.

## Always

- TypeScript strict. No `@ts-ignore`, no `eslint-disable`, no skipped tests.
- Mobile: only libraries that work in Expo Go; ask before adding a package. Screens must be
  accessible (labels, 44 pt touch targets), use safe areas and keyboard avoiding, support French,
  Arabic (RTL) and English, and light and dark themes.
- Server: validate every input with Zod, answer errors in the shape of `docs/api-contract.md` when it
  exists, use Prisma through `server/lib/prisma.ts`, never write raw SQL with string concatenation.
  A schema change needs a migration that Rania reviews. Roles are `CLIENT`, `PROVIDER` and `ADMIN` (nobody can register as `ADMIN`).
- Never write secrets in code, comments or tests. Never commit `.env`.
- Commit messages: Conventional Commits (`feat(api): add health route`). **No AI attribution:** no
  `Co-authored-by` line for an AI, no "Generated with ..." or "Made-with" line.

## Project skills

Ten project skills are in `.github/skills/` (copies of `.claude/skills/`, kept in sync by
`bash scripts/sync-skills.sh`): `proxiservice-task`, `proxiservice-git-push`, `proxiservice-api`, and for
the mobile UI `proxiservice-design`, `proxiservice-screen`, `proxiservice-motion`, `proxiservice-media`,
`proxiservice-a11y-i18n`, `proxiservice-charts` and `proxiservice-ui-review`. The design lives in
`docs/design/` (Atelier: `design-system.md`, `tokens.json`, `screens/`): use the theme in
`mobile/src/lib/theme.ts` and the UI kit in `mobile/src/components/ui/`, never hard-coded colours.

## Before suggesting the work is done

```bash
# server/
npm run lint && npm run typecheck && npm test && npm run build
# mobile/
npx expo lint && npx tsc --noEmit && npm test && npx expo-doctor
```
