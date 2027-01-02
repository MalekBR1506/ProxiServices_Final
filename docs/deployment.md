# Deployment (M13): steps for Malek

How the project is deployed, and the steps for Malek. The real setup today:

- **Server** (`server/`, Next.js API): on Vercel, already connected to GitHub. **Production is the `develop`
  branch**: every merge into `develop` deploys the API by itself (`https://depanini-api.vercel.app`), and every
  PR gets its own **preview** deployment (the "Vercel" check of the PR). The database is a hosted MariaDB. You
  do not need the manual workflow `deploy-server.yml` for this (see step 8).
- **Mobile**: nobody installs a build. The team opens the app in **Expo Go** from an **EAS Update** on the
  channel `preview`, so Rania and Imen do not need your laptop.

Files of this setup: `mobile/eas.json`, `runtimeVersion` in `mobile/app.json`, `server/vercel.json`.
Check the current screens and prices of each service while you do the steps: they change.

## 1. Accounts to create (you)

| Service   | For                          | Notes                                                                       |
| --------- | ---------------------------- | --------------------------------------------------------------------------- |
| Expo      | EAS Update, the project id   | https://expo.dev, free plan. Invite Rania and Imen to the organization      |
| Vercel    | The API                      | Sign in with the GitHub account that owns the repository                    |
| A MariaDB | The production database      | See step 2. Use a different account or project from the development one     |
| (later)   | Sentry, Gemini, Groq, e-mail | Only if you want those features online, see the table of variables (step 4) |

## 2. The database (MariaDB host)

The API needs a MariaDB (or MySQL) that **Vercel can reach over the internet** (a public host name, port
3306, TLS if the provider offers it). XAMPP on a laptop does not work. Any managed MariaDB/MySQL service, or a
MariaDB container on a small server, is fine. What you need from the provider:

1. A database `proxiservice` with `CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`.
2. A user with all rights on that database only (not the root user).
3. The connection string: `mysql://USER:PASSWORD@HOST:3306/proxiservice` (URL-encode special characters of the
   password: `@` is `%40`, `#` is `%23`).

Create the tables once, **from your PC** (Vercel does not run migrations):

```bash
cd server
# PowerShell: $env:DATABASE_URL="mysql://USER:PASSWORD@HOST:3306/proxiservice"
DATABASE_URL="mysql://USER:PASSWORD@HOST:3306/proxiservice" npx prisma migrate deploy
```

Never run `prisma migrate dev` or `prisma db seed` against this database. The seed makes demo accounts with the
password `Demo1234`: do not seed a real database. For a demo for the team, create the accounts by hand in the
app, or seed a second, separate "demo" database. After every merged PR that adds a migration, run `migrate
deploy` again, in the order of the next section.

### The order for a PR with a migration

Vercel deploys by itself when a PR is merged into `develop`. Code that reads a new column would be live before
the column exists, and the hosted API would fail until the migration runs. So the team follows this order, every
time a PR has a migration (the PR description says so):

1. **Backup** the hosted database (`mysqldump`, saved outside the repository).
2. Run `npx prisma migrate deploy` against the hosted database, **from the branch of the PR** (so that it has the
   migration files). A new nullable column or a new table does not break the code that is live.
3. **Merge** the PR. Vercel deploys, and the new code finds its columns.
4. Check `https://depanini-api.vercel.app/api/health`.

A migration that removes or renames a column or changes its type is different: the live code stops working the
moment it runs. Ask Rania first and plan it as two PRs (add, then remove later). PRs of the same wave are
deployed one by one, each with its own migration before its merge.

## 3. The server on Vercel

1. vercel.com, **Add New... Project**, import `MalekBR1506/ProxiServices_Final`.
2. **Root Directory**: `server`. Framework: Next.js (detected, and set in `server/vercel.json`).
3. **Node.js Version** (Settings, General): `24.x` (the repository uses Node 24, see `.nvmrc`).
4. Build and install commands come from `server/vercel.json`: `npm ci`, then `npx prisma generate && npx next
build`. Leave the Project Settings overrides empty.
5. **Environment Variables** (Settings): add the variables of step 4 for **Production** and **Preview**.
   `DATABASE_URL` must be there for the build too (Prisma reads it when it loads its config).
6. **Deploy**. Then check `https://<your-project>.vercel.app/api/health`: it answers `{ "ok": true }`.
7. Production branch: **`develop`** (Settings, Git). PRs get a preview deployment, a merge into `develop`
   deploys Production. Do not push to `main` or `develop` yourself: merge PRs as usual.

If the first request after a pause is slow, that is the serverless start. If many requests fail with "too many
connections", the provider limits connections: lower the limit of the pool or take a plan with more.

## 4. Environment variables

Values below are **fake**. Real values go only in Vercel (Settings, Environment Variables), never in git.

### Server (`server/.env.example` on `develop`)

| Name           | Required | Fake value                                                          | Real value                                                                         |
| -------------- | -------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `DATABASE_URL` | yes      | `mysql://proxi_user:fake-password@db.example.com:3306/proxiservice` | The connection string of step 2                                                    |
| `JWT_SECRET`   | yes      | `fake-secret-fake-secret-fake-secret-1234`                          | New random value of at least 32 characters, different from development             |
| `LLM_API_KEY`  | no       | `fake-gemini-key`                                                   | Gemini key. Empty = Gemini off (the chatbot then uses Groq or the keyword answers) |
| `SENTRY_DSN`   | no       | `https://fake@o0.ingest.sentry.io/0`                                | DSN of the Sentry project (ask Rania). Empty = error reporting off                 |

#### Optional: TLS and pool size of the database

Added by M39 (#158, merged into `develop`).

| Name                  | Required | Fake value  | Real value                                                                                                                                                                        |
| --------------------- | -------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_POOL_LIMIT` | no       | `3`         | On Vercel use `3`: every instance opens its own pool. Empty = the driver default (10)                                                                                             |
| `DATABASE_SSL`        | no       | `no-verify` | Leave empty until a connection has been tested. `true` = TLS with certificate check, `no-verify` = TLS without the check (self-signed certificate). Details in `docs/database.md` |

Generate the secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

### Added by open pull requests (not on `develop` yet)

Add them when the PR is merged; the names come from the `.env.example` of each branch.

| Name                    | PR / branch          | Fake value                               | Real value                                                     |
| ----------------------- | -------------------- | ---------------------------------------- | -------------------------------------------------------------- |
| `LLM_MODEL`             | chatbot (#69)        | `fake-model-name`                        | Gemini model name (see `server/.env.example` of #69)           |
| `GROQ_API_KEY`          | chatbot (#69)        | `fake-groq-key`                          | Key from console.groq.com. Empty = no backup                   |
| `GROQ_MODEL`            | chatbot (#69)        | `fake-model-name`                        | Groq model name                                                |
| `SMTP_USER`             | password reset (#75) | `fake.sender@example.com`                | The Gmail address that sends the codes                         |
| `SMTP_PASS`             | password reset (#75) | `fake app password`                      | A Gmail app password (not the account password)                |
| `MAIL_FROM`             | password reset (#75) | `ProxiService <fake.sender@example.com>` | Optional sender text                                           |
| `BLOB_READ_WRITE_TOKEN` | photos (job-photos)  | `fake-blob-token`                        | Created by Vercel when you add a **Blob** store to the project |

### Mobile (`mobile/.env.example`)

| Name                     | Fake value                           | Real value                                              |
| ------------------------ | ------------------------------------ | ------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`    | `https://fake-api.vercel.app`        | `https://depanini-api.vercel.app` (no slash at the end) |
| `EXPO_PUBLIC_SENTRY_DSN` | `https://fake@o0.ingest.sentry.io/1` | DSN of the app project (ask Rania). Empty = off         |
| `EXPO_PUBLIC_DEV_LOCALE` | `ar`                                 | Dev only: do not set it online                          |

`EXPO_PUBLIC_` values are written into the app when the update is built: they are **public**. Never put a
secret in them. They are set on expo.dev (step 5), not in git.

## 5. The app: EAS Update on the channel `preview`

`mobile/eas.json` has three profiles (`development`, `preview` with the channel `preview`, `production`).
`app.json` has `runtimeVersion` with the policy `appVersion`: an update only reaches apps with the same
`version`.

Do this once, from `mobile/`, with the EAS CLI (you decide how to run it: `npx eas-cli@28.5.0 ...` needs no
global install; the version is fixed on purpose, update it by hand when you want a newer one, and use the same number in `.github/workflows/publish-app.yml`):

```bash
npx eas-cli@28.5.0 login
npx eas-cli@28.5.0 init                 # creates the project on expo.dev, writes extra.eas.projectId in app.json
npx eas-cli@28.5.0 update:configure     # writes updates.url in app.json
```

`update:configure` also asks to install **`expo-updates`**. The rule of the project is "ask before adding a
package": that is **your decision**. It works in Expo Go (it is part of it), so it is allowed. Run
`npx expo install expo-updates` if you accept, then commit `app.json`, `package.json` and the lock file in a
PR (never on `develop` directly).

The API address is public (not a secret). For **builds** (`eas build`, profiles `preview` and `production`) it is
already in `mobile/eas.json` (`env`). `eas update` does **not** read that field: it only uses the variables stored
on expo.dev. So for **updates**, put the address in the `preview` environment of the project on expo.dev
(Project, Environment variables) or with the CLI:

```bash
npx eas-cli@28.5.0 env:create --name EXPO_PUBLIC_API_URL --value https://depanini-api.vercel.app --environment preview --visibility plaintext
```

Publish an update:

```bash
cd mobile
npx eas-cli@28.5.0 update --channel preview --environment preview --message "first preview"
```

The command prints a link and a QR code.

## 6. How the teammates open the app with Expo Go

1. Install **Expo Go** from the store, on a real phone (any network: no Wi-Fi sharing with your laptop).
2. Make an Expo account and ask you to add them to the organization (step 1).
3. Open the update link or scan its QR code (the page of the update on expo.dev has both), or open Expo Go,
   tab "Projects", the project `proxiservice`.
4. Sign in to the app with an account that exists in the **production** database.

After each merge on `develop` that changes the app, publish a new update with the `update` command above: the
phones get it the next time they open the app. A change of the **server** needs a new Vercel deploy (automatic
on a merge into `develop`) and, when there is a migration, `migrate deploy` **before the merge** (see "The order
for a PR with a migration" in step 2).

## 7. Checklist before telling the team

- [ ] `https://<project>.vercel.app/api/health` answers `{ "ok": true }`.
- [ ] A client registers and logs in from Expo Go on a phone on mobile data (not on your Wi-Fi).
- [ ] No `.env`, no key, no password was committed (`git status` before each commit).
- [ ] `JWT_SECRET` of production is not the one of development.
- [ ] The demo seed was **not** run on the production database.

## 8. The two manual workflows (optional)

**`deploy-server.yml` is optional and not needed**: Vercel already deploys every PR and every merge into `develop`
by itself, and running it as well would deploy the same code twice. Keep it only for a deploy that does not come
from a push (for example a redeploy with new variables); otherwise ignore it. `publish-app.yml` is the only way
the app update is published. Both are in `.github/workflows/`, start only with **Run workflow** (GitHub, Actions) and never by a push or
a PR. If a secret is missing they end in success with a yellow warning that names it, and do nothing.

| Workflow            | Secrets                                              | Also needed                                           | Does                                                                      |
| ------------------- | ---------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------- |
| `deploy-server.yml` | `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | The Vercel project of step 3                          | Deploys `server/` (preview or production). It never runs a migration      |
| `publish-app.yml`   | `EXPO_TOKEN`                                         | `extra.eas.projectId` and `updates.url` in `app.json` | Publishes an EAS Update on `preview`, prints the Expo Go link and QR code |

Add the secrets in the repository: Settings, Secrets and variables, Actions. Create the Vercel token at
vercel.com/account/tokens and the Expo token at expo.dev (Account settings, Access tokens). The ids of the
Vercel project are in its Settings, General (or in `server/.vercel/project.json` after `vercel link`).
