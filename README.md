# ProxiService

ProxiService is a mobile app for local services in Tunisia. Clients find nearby
providers (plumbers, electricians, AC repair, painters, cleaners…) on a list and a map, book them,
chat with them, follow the booking and review them with photos.

Providers manage their profile, services, availability and service area. Admins validate providers
and handle reports. An AI chatbot (French, Arabic, Tunisian derja, English) understands the problem
and suggests the best-ranked providers.

## Status

What works on `develop` today:

- **API** (`server/app/api/`): `GET /api/health`; register, login and current user
  (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`, JWT); categories and provider search
  with filters, distance and sorting (`GET /api/categories`, `GET /api/providers`); the public
  provider page (`GET /api/providers/{id}`); the provider profile and services
  (`/api/provider/profile`, `/api/provider/services`); bookings (create, list, detail, status
  changes with a transition map and client cancel); reviews (`/api/bookings/{id}/review`,
  `/api/providers/{id}/reviews`); favourites (`/api/favourites`); notifications (list and mark as
  read); in-app chat between a client and a provider (`/api/bookings/{id}/messages`); reports of a
  problem (`/api/reports`); admin routes (stats, provider list, approve or suspend a
  provider, admin action log).
- **Database:** the Prisma schema, its migrations (all in `server/prisma/migrations`) and a seed
  with demo accounts and sample data.
- **Tests:** Vitest unit tests (auth, validation, bookings, search, admin, reviews, favourites,
  notifications, chatbot prompt helpers) and integration tests against a real `_test` database
  (auth routes, database helpers).
- **Mobile:** login and register screens, session kept with `expo-secure-store`, one tab bar per
  role (client, provider, admin) with the account section and logout, the home and search screens,
  the public provider screen, the provider profile screen and its edit form, the booking request
  (#100), the client bookings (#95) and provider requests (#96) screens, the booking detail, the
  chat (#99), the report of a problem (#93), the review screen, favourites, the notifications
  screen (local notifications), the admin action history, the UI kit (dev screen),
  loading / empty / error states, error boundaries and an offline banner. Some tabs are still
  placeholders.
- **CI** (GitHub Actions): server checks with a MariaDB container (lint, typecheck, migrations,
  unit and integration tests, build), mobile checks (lint, typecheck, tests, expo-doctor), the
  no-AI-co-author check and the skills sync check.

Work in progress is in the open pull requests (chatbot, dark mode, bookings screens, chat, reports, languages, map…): see the Pull requests tab.

Anything marked _(planned)_ below is not in the repo yet.

## Stack

| Part   | Technology                                                                    |
| ------ | ----------------------------------------------------------------------------- |
| Mobile | Expo (SDK 58) + Expo Router + TypeScript, opened with **Expo Go**             |
| Server | Next.js (App Router, used as an API only) + TypeScript                        |
| Data   | Prisma ORM + MariaDB (local: XAMPP MySQL)                                     |
| Auth   | JWT (`jose`) + bcrypt, Zod validation                                         |
| Tests  | Vitest (server), Jest with `jest-expo` (mobile)                               |
| CI/CD  | GitHub Actions; deployment (server on Vercel, app via EAS Update) _(planned)_ |
| Style  | Prettier + ESLint in both folders                                             |

## Architecture

App (Expo Go) ↔ API (Next.js) ↔ MariaDB. The component and database diagrams are in
[docs/architecture.md](docs/architecture.md).

## Folder structure

```
mobile/                    Expo app (all app code is in mobile/src/, the @/ alias points to it)
  src/app/                 Expo Router screens, one folder per route group:
    (auth)/                login, register
    (client)/              client tabs: home, search, bookings, profile
    (provider)/            provider tabs: requests, agenda, services, account
    (admin)/               admin tabs: overview, providers, reports
    (admin-screens)/       admin screens on top of the tabs: action history
    (app)/                 other logged-in screens: booking (new, detail), chat, review, report,
                           provider (public page), favourites, profile-edit, delete-account,
                           pick-location, ui-kit (dev only)
  src/components/ui/       UI kit: Button, Card, TextField, Sheet, Toast, states, OfflineBanner...
  src/components/          auth, admin and navigation components
  src/lib/                 theme, API client, auth and session, connectivity, error messages
  src/__tests__/           Jest tests
  src/i18n/                fr.json, ar.json, en.json and the language picker
server/                    Next.js API
  app/api/                 route handlers: health, auth, categories, providers, bookings, chat,
                           reports, reviews, favourites, notifications, admin
  lib/                     prisma client, auth/, admin/, booking/, search/, validation/, chatbot/
  prisma/                  schema.prisma, migrations/, seed.ts and the seed data
  tests/                   Vitest unit tests; tests/integration/ uses a real test database
docs/                      database, API contract, bookings, chatbot, design (docs/design/)
e2e/                       Maestro end-to-end tests of the demo flow (see e2e/README.md)
scripts/                   commit-message check, skills sync, tracker issues
```

## Set up from zero

Follow the sections in this order: install, database, server, then the app.

You need [Git](https://git-scm.com/), Node 24 LTS with npm (pinned in `.nvmrc`: `nvm use`, or
nvm-windows), [XAMPP](https://www.apachefriends.org/) and **Expo Go** on your phone.

```bash
git clone https://github.com/MalekBR1506/ProxiServices_Final.git
cd ProxiServices_Final
npm install              # at the root: activates the git hooks
cd server && npm install && cd ..
cd mobile && npm install && cd ..
```

## Database (XAMPP)

1. Start **MySQL** in the XAMPP Control Panel. It must show port `3306`.
2. Open <http://localhost/phpmyadmin>, go to the **SQL** tab and run:
   `CREATE DATABASE proxiservice CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
3. Create the server's environment file:

   ```bash
   cd server
   cp .env.example .env   # on Windows cmd: copy .env.example .env
   ```

4. In `server/.env`, keep `DATABASE_URL` as it is for XAMPP, and replace `JWT_SECRET` with your own
   value. This prints one:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

5. Still in `server/`, create the tables, then add the demo data:

   ```bash
   npx prisma migrate deploy
   npx prisma db seed
   ```

Troubleshooting (port 3306 busy, MySQL not starting): [docs/database.md](docs/database.md).

### Demo accounts (seed)

`npx prisma db seed` (in `server/`) creates 8 categories, 20 sample providers with their services,
sample bookings and reviews, and these accounts. The password of every account is `Demo1234`.

| Role     | Email                      |
| -------- | -------------------------- |
| Client   | `client@proxiservice.tn`   |
| Provider | `provider@proxiservice.tn` |
| Admin    | `admin@proxiservice.tn`    |

The seed can run twice without creating duplicates. Local development only: these passwords are
public, never seed a production database.

## Run the server

```bash
cd server
npx next dev -H 0.0.0.0
```

`-H 0.0.0.0` makes the API reachable from your phone, not only from your laptop. Keep this terminal
open.

Check it works, in another terminal:

```bash
curl http://localhost:3000/api/health
# {"ok":true}
```

`/api/health` answers even without the database. To check the database too, log in with a demo
account (on Windows PowerShell, use Git Bash for this command):

```bash
curl -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"client@proxiservice.tn","password":"Demo1234"}'
# {"token":"...","user":{...}}
```

## Run the app with Expo Go

Keep the server running (previous section), then:

1. Install **Expo Go** on your phone (Android: Play Store, iPhone: App Store).
2. Put your phone and your laptop on the **same Wi-Fi**.
3. Find your laptop's Wi-Fi IP: run `ipconfig` (Windows) and read the IPv4 address of the Wi-Fi
   adapter.
4. Set up the app:

   ```bash
   cd mobile
   cp .env.example .env   # on Windows cmd: copy .env.example .env
   ```

   Edit `mobile/.env` and set `EXPO_PUBLIC_API_URL="http://<your-laptop-wifi-ip>:3000"`. Do not use
   `localhost`: on the phone it points to the phone itself.

5. Start it (still in `mobile/`) and scan the QR code (Expo Go on Android, the Camera app on
   iPhone):

   ```bash
   npx expo start
   ```

The laptop's IP changes from one Wi-Fi to another. When it does, update `mobile/.env` and restart
with `npx expo start -c`.

If the phone cannot connect, use a tunnel instead: `npx expo start --tunnel` (Expo asks to install
`@expo/ngrok` the first time).

**Phone cannot reach the API?** Open `http://<your-laptop-wifi-ip>:3000/api/health` in the phone's
browser. If it does not load, Windows Firewall is probably blocking port 3000 (common when the
Wi-Fi is set to "Public"). Allow inbound TCP port 3000 in Windows Defender Firewall.

### Notifications

While the app is open, it asks the server for new notifications every 30 seconds and shows them as
**local notifications** (allow them when the phone asks). This works in Expo Go. Expo Go on Android
warns that `expo-notifications` is not fully supported: that is about remote push only.

**Remote push** (a notification while the app is closed) needs a development build. It is out of
scope.

## Error reporting (Sentry)

Sentry reports **errors only** (no tracing): the errors of the API routes (`server/`) and the
JavaScript errors of the app in Expo Go (`mobile/`). Native crashes need a development build and are
out of scope.

- **Two Sentry projects**, one for the server and one for the mobile app. Each person puts their own
  DSN in their local `.env`: `SENTRY_DSN` in `server/.env` and `EXPO_PUBLIC_SENTRY_DSN` in
  `mobile/.env` (names are in both `.env.example` files). **An empty DSN turns Sentry off** and
  everything runs normally.
- **Never commit a DSN or an auth token.** Source map upload comes later with M13 (the token will be
  a GitHub secret).
- **What is removed before an event is sent** (`scrubEvent`, in `server/lib/monitoring/` and
  `mobile/src/lib/`; the two copies must stay the same): the `Authorization`, `Cookie` and
  `Set-Cookie` headers, request cookies and body, the user, emails, Tunisian phone numbers (8 digits,
  with or without `+216`), JWT and `Bearer` tokens, and any field named like `token`, `secret`,
  `password` or `key`. If the scrubber fails, the event is dropped. **Names and addresses are not
  detected.**
- **Check it works:** put your DSN in your `.env`, restart, throw a test error in an API route and one
  in the app, and see both in Sentry within a minute. Check that no email, phone number or token
  appears in the events. Remove the test errors afterwards.
- **Known limits:** `@sentry/nextjs` 11 (server) has no `sendDefaultPii`, so the server uses
  `dataCollection` to turn personal data off; the app (`@sentry/react-native` 8) uses
  `sendDefaultPii: false`.
- **Tested live** with real Sentry projects, the server on a laptop and the app on an iPhone in Expo
  Go: a test error from an API route and one from the app both arrived, with the email, phone number
  and token removed. **Not tested:** running with an empty DSN (only unit tests cover it), Android,
  release or development builds, native crashes.

## Environment variables

Each `.env` file is local and never committed. Copy it from the `.env.example` next to it.

### Server: `server/.env`

| Variable       | Required          | What it does                                                                                                                                        |
| -------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL` | Yes               | Address of the MariaDB database. XAMPP default: `mysql://root:@localhost:3306/proxiservice`.                                                        |
| `JWT_SECRET`   | Yes               | Signs the login tokens (how long they last is in [the API contract](docs/api-contract.md)). At least 32 characters. Changing it logs everybody out. |
| `LLM_API_KEY`  | No (not used yet) | Key of the AI provider of the chatbot, which is not on `develop` yet. Leave it empty.                                                               |
| `SENTRY_DSN`   | No                | Address of the Sentry project of the server. Empty = Sentry is off (see [Error reporting](#error-reporting-sentry)).                                |

### App: `mobile/.env`

Everything starting with `EXPO_PUBLIC_` is bundled into the app and readable by anyone who has it:
never put a secret there. Restart with `npx expo start -c` after a change.

| Variable                 | Required | What it does                                                                                                                                                        |
| ------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`    | Yes      | Address of the API: `http://<your-laptop-wifi-ip>:3000`.                                                                                                            |
| `EXPO_PUBLIC_SENTRY_DSN` | No       | Address of the Sentry project of the app. Empty = Sentry is off (see [Error reporting](#error-reporting-sentry)). It is public, like every `EXPO_PUBLIC_` variable. |
| `EXPO_PUBLIC_DEV_LOCALE` | No       | Development only: forces the language (`fr`, `ar` or `en`). In Expo Go it changes the text, not the right-to-left layout: use a phone set to Arabic.                |

### Integration tests: `server/.env.test`

Only needed for `npm run test:integration` (see [Tests](#tests)).

| Variable       | Required | What it does                                                                          |
| -------------- | -------- | ------------------------------------------------------------------------------------- |
| `DATABASE_URL` | Yes      | A **separate** database whose name ends in `_test`. The tests delete every row in it. |
| `JWT_SECRET`   | Yes      | A made-up secret of at least 32 characters, only for the tests.                       |

## Tests

```bash
# server/: unit tests (no database needed)
npm test

# server/: integration tests, against a separate database whose name ends in _test
# once: create proxiservice_test in phpMyAdmin, copy .env.test.example to .env.test, then
npm run test:db:migrate
npm run test:integration

# mobile/
npm test
```

The integration tests delete every row of their database: they refuse to run on a database whose
name does not end in `_test`.

### End-to-end tests (Maestro)

The demo flow (login of the three roles, the client books, the provider accepts, the client reviews) is
tested by [Maestro](https://maestro.mobile.dev) flows in `e2e/`. They run on your laptop with an Android
emulator or phone and Expo Go, on a separate database `proxiservice_e2e` that `e2e/reset-db.ps1` resets.
The 4 steps are in [e2e/README.md](e2e/README.md).

## Quality checks

Run these before every push. CI runs the same checks (except `format:check`) on every pull request
into `develop` or `main`.

```bash
# server/
npm run lint && npm run typecheck && npm test && npm run build && npm run format:check

# mobile/
npx expo lint && npx tsc --noEmit && npm test && npx expo-doctor && npm run format:check
```

`npm run typecheck` runs `next typegen` first (plain `tsc` fails on a fresh clone).
`npm run format` (in `server/` or `mobile/`) fixes formatting with Prettier.

## Branches and commits

- `main`: releases only.
- `develop`: integration branch (the default branch).
- One branch per task, created from `develop`, merged back with a pull request.
- Nobody pushes directly to `main` or `develop`.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), one logical
change per commit:

```
feat(api): add health route
fix(mobile): keep the keyboard from covering the login button
docs(readme): add project description
chore: add gitignore and env examples
```

## Screenshots

Not added yet. The images go in [docs/screenshots/](docs/screenshots/README.md). Planned:

- Login and register
- Client tabs and profile
- Provider tabs and account
- Admin overview and action history
- UI kit in light and dark mode
- Offline banner and error states

## Team

Malek Ben Romdhane, Rania Bouali, Imen Ferchichi – CS 488, MUST University.
