# ProxiService

ProxiService is a mobile app for local services in Greater Tunis, Tunisia. Clients find nearby
providers (plumbers, electricians, AC repair, painters, cleaners…) on a list and a map, book them,
chat with them, follow the booking and review them with photos.

Providers manage their profile, services, availability and service area. Admins validate providers
and handle reports. An AI chatbot (French, Arabic, Tunisian derja, English) understands the problem
and suggests the best-ranked providers.

> Status: project setup (milestone M1). Only the empty app and `GET /api/health` exist so far.
> Anything marked _(planned)_ below is not in the repo yet.

## Stack

| Part   | Technology                                                        |
| ------ | ----------------------------------------------------------------- |
| Mobile | Expo (SDK 58) + Expo Router + TypeScript, opened with **Expo Go** |
| Server | Next.js (App Router, used as an API only) + TypeScript            |
| Data   | Prisma ORM + MariaDB (local: XAMPP MySQL) _(planned)_             |
| Auth   | JWT (`jose`) + bcrypt, Zod validation _(planned)_                 |
| Tests  | Vitest _(planned)_                                                |
| CI/CD  | GitHub Actions; server on Vercel, app via EAS Update _(planned)_  |
| Style  | Prettier + ESLint in both folders                                 |

## Folder structure

```
mobile/                 Expo app (all app code is in mobile/src/, the @/ alias points to it)
  src/app/              Expo Router screens
  src/components/       UI components            (planned)
  src/lib/              theme, API client, auth  (planned)
  src/i18n/             fr.json, ar.json, en.json (planned)
server/                 Next.js API
  app/api/health/       GET /api/health  ->  { "ok": true }
  app/api/...           other route handlers     (planned)
  lib/, prisma/, tests/ server code, database schema, tests (planned)
docs/                   design, API contract, architecture (planned)
```

## Run the server

Requirements: Node 24 LTS and npm. We all use Node 24 LTS (`nvm use` / nvm-windows; the version is
pinned in `.nvmrc`).

```bash
cd server
cp .env.example .env     # on Windows cmd: copy .env.example .env
npm install
npx next dev -H 0.0.0.0
```

`-H 0.0.0.0` makes the API reachable from your phone, not only from your laptop. Fill in `.env`
with your own values (never commit it). The health check does not need the database yet.

Check it works:

```bash
curl http://localhost:3000/api/health
# {"ok":true}
```

### Emails: the 6-digit codes

The forgot password and email verification flows send a 6-digit code by email (valid 15 minutes).
You do **not** need an email account to work on them:

- **Development, no setup:** leave `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` empty in `server/.env`.
  The code is printed in the terminal where `npx next dev` runs, on a line like
  `[mail] PASSWORD_RESET code for you@example.com: 123456`. Nothing is sent.
- **Real emails (optional):** use a Gmail account with an app password. In your Google account, turn
  on 2-step verification, open _Security > 2-step verification > App passwords_, create one for
  "ProxiService", and put it in `server/.env`:

  ```
  SMTP_USER="your.account@gmail.com"
  SMTP_PASS="abcd efgh ijkl mnop"   # the app password, not the account password
  MAIL_FROM="ProxiService <your.account@gmail.com>"   # optional, empty = SMTP_USER
  ```

  Restart the server after changing `.env`.

- **Production:** `SMTP_USER` and `SMTP_PASS` are required. Without them the server refuses to send a
  code, and it never prints one in its logs.

Never commit a real password: `server/.env` is git-ignored, and `.env.example` only has empty values.

## Database (XAMPP)

1. Install XAMPP and start **MySQL** in the XAMPP Control Panel.
2. Open <http://localhost/phpmyadmin> and run:
   `CREATE DATABASE proxiservice CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
3. In `server/`, copy `.env.example` to `.env`, run `npm install` (it generates the Prisma client
   automatically; `npx prisma generate` is the manual fallback), then run `npx prisma migrate dev`
   and `npx prisma db seed` (demo accounts and sample data, local development only).

Full steps and troubleshooting (port 3306 busy, MySQL not starting): [docs/database.md](docs/database.md).

## Run the app with Expo Go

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

5. Start it and scan the QR code (Expo Go on Android, the Camera app on iPhone):

   ```bash
   npm install
   npx expo start
   ```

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

## Quality checks

Run these before every push (there is no CI yet):

```bash
# server/
npm run lint && npx tsc --noEmit && npm run build && npm run format:check

# mobile/
npx expo lint && npx tsc --noEmit && npx expo-doctor && npm run format:check
```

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

## Team

Malek Ben Romdhane, Rania, Imen – CS 488, MUST University.
