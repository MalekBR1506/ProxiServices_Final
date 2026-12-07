---
name: proxiservice-api
description: Rules for the ProxiService server API (Next.js App Router used as an API only, Prisma 7 with MariaDB, Zod validation, JWT auth, Vitest tests, migrations). Use when creating or changing anything under server/, including route handlers, validation, auth, Prisma queries, the schema and tests.
---

# Server API

`server/` is Next.js 16 (App Router) used **only as an API**, with TypeScript, Prisma 7 on MariaDB,
Zod, `jose` (JWT) with `bcrypt`, and Vitest.

## Where files go

- Route handlers: `server/app/api/<area>/.../route.ts` (areas: auth, providers, bookings, reviews,
  chat, notifications, reports, admin). Today only `app/api/health/route.ts` exists.
- Helpers: `server/lib/` (`prisma.ts` exists; `auth/`, `validation/`, `booking/`, `chatbot/`,
  `search/` are planned). Tests: `server/tests/<area>/` (planned). Check a file exists before you
  import it, and reuse it instead of writing a second one.
- The generated client is `server/app/generated/prisma/` (git-ignored). Import it as
  `@/app/generated/prisma/client`. Never edit or commit it. `npm install` regenerates it.

## Writing a route

- Export one function per HTTP method (`GET`, `POST`, `PATCH`, ...). Return `Response.json(...)`.
- **The app uses `cacheComponents`:** a handler that reads no request data is prerendered at build
  time. For a route that must run per request (health, anything with data), call
  `await connection()` from `next/server`, or read the request.
- **Validate every input with Zod** (body, query, path params) and answer a 400 with the error shape
  below. Never trust a client ID, role or price.
- **Check authentication and permissions on the server**: read the `Authorization: Bearer <token>`
  header, verify the JWT, then check the role (`CLIENT`, `PROVIDER` or `ADMIN`) and
  that the resource belongs to the caller. A resource that belongs to someone else answers `404`.
  Every route in `app/api/admin/` starts with `requireRole(request, 'ADMIN')` (no middleware); a test
  (`tests/admin/guard.test.ts`) enforces it.
- Get the database only through `server/lib/prisma.ts`. Use Prisma's query API. Never build SQL by
  concatenating strings. Use a transaction when a check and a write must happen together (for
  example a booking time slot).
- Never return `passwordHash` or any secret. Hash passwords with `bcrypt`. Secrets come from
  environment variables (`JWT_SECRET`, `DATABASE_URL`, ...): names go in `server/.env.example`, with
  fake values. Never commit `.env`.

## Contract and errors

When they exist, follow `docs/api-contract.md` (paths, methods, who can call them, error codes) and
`docs/bookings.md` (booking statuses and who can change them). Do not invent a route or a status.
Errors have one shape: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "fields": {...} } }`
with `fields` only for validation errors. If the contract and the code disagree, ask the user.

## Database

- A schema change needs a migration: `npx prisma migrate dev --name <name>`. **Rania, the database
  owner, reviews every migration.** The `migration.sql` must match the schema.
- Table names are snake_case (`@@map`) because Windows XAMPP ignores table-name case and the Linux
  CI database does not. The database collation is `utf8mb4_unicode_ci`.
- `User.phone` is the single source of truth for phone numbers.

## Tests and checks

- Add a Vitest test for new logic (validation, permissions, calculations, status transitions).
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run format:check`. CI also
  applies the migrations to a MariaDB container.
- After a route changes, give the user the exact `curl` command and the expected answer, for
  example `curl http://localhost:3000/api/health` returns `{"ok":true}`. Wait for their confirmation.
