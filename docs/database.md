# Database setup (XAMPP)

ProxiService uses Prisma with MariaDB. Locally, the database comes from XAMPP's MySQL.

## Setup

1. Install [XAMPP](https://www.apachefriends.org/) (the default folder is `C:\xampp`).
2. Open the XAMPP Control Panel and click **Start** next to **MySQL**. It must show port `3306`.
3. Open <http://localhost/phpmyadmin>, go to the **SQL** tab and run:

   ```sql
   CREATE DATABASE proxiservice CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

4. Create your environment file (never commit `.env`):

   ```bash
   cd server
   cp .env.example .env     # on Windows cmd: copy .env.example .env
   ```

   The default `DATABASE_URL="mysql://root:@localhost:3306/proxiservice"` matches XAMPP (user `root`,
   no password).

5. Install and create the tables:

   ```bash
   npm install
   npx prisma migrate dev
   ```

   `npm install` also generates the Prisma client automatically (it runs `prisma generate` and
   does not need `DATABASE_URL`). The client is written to `server/app/generated/prisma`, which is
   not committed. If it is ever missing, for example after deleting that folder, run
   `npx prisma generate` by hand.

6. Fill the database with demo data (see [Demo data](#demo-data-seed)):

   ```bash
   npx prisma db seed
   ```

7. Start the API: see [Run the server](../README.md#run-the-server) for `npx next dev -H 0.0.0.0`.

## Demo data (seed)

`npx prisma db seed` fills an empty database with demo data. You can run it twice: it updates the
same rows and creates no duplicates. Booking dates are relative to the day of the first run and are
not changed by later runs.

Demo accounts (password for both: `Demo1234`):

| Role     | Email                      | Notes                                          |
| -------- | -------------------------- | ---------------------------------------------- |
| Client   | `client@proxiservice.tn`   | Owns all the sample bookings                   |
| Provider | `provider@proxiservice.tn` | Ben Arous, 2 categories, 3 services, 3 reviews |

> **Local development only.** These accounts have a public password. Never run the seed against a
> production database.

What the seed creates:

- 16 categories (plumbing, electricity, ac-repair, carpentry, painting, cleaning, locksmith, appliances,
  gardening, masonry, tiling, heating, ironwork, aluminium-joinery, moving, satellite-tv) with names
  in French, Arabic and English and an Ionicons icon. They are in `server/prisma/data/categories.ts`.
- 22 users and 21 provider profiles: the 2 demo accounts and 20 sample providers
  (`provider01@proxiservice.tn` to `provider20@proxiservice.tn`, same password), spread over 19
  delegations of Greater Tunis, each with 1 to 3 categories.
- 57 services with prices in DT.
- 12 bookings: the demo client and provider have one in every status (`PENDING`, `ACCEPTED`,
  `DECLINED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) plus 2 more `COMPLETED`; 4 other providers
  have one `COMPLETED` booking each.
- 7 reviews, one per `COMPLETED` booking. `ratingAvg` and `ratingCount` of every provider are
  computed from them (the demo provider has 4.67 and 3).

Coordinates of the sample providers are random points within about 2 km of a delegation centre. The
27 delegations of Greater Tunis (Tunis, Ariana, Ben Arous and Manouba) and their centre coordinates
are in `server/prisma/data/delegations.ts`. The sample phone numbers are random and not real.

## Deleting an account

A user can delete their own account (task R17). The row of `users` is **not removed**: the personal data
is erased and `users.deletedAt` is set to the time of the deletion. `deletedAt` is `NULL` for every
active account. This keeps the bookings and the reviews that other people rely on.

**Erased:**

- name, email, phone (`users.phone` is nullable for this reason) and the password hash: the account can
  not be used to log in again;
- the bio and the photo of a provider (there is no photo column yet: it is erased when it exists), and
  the latitude and longitude of its profile (where it works);
- the chat messages and conversations of the user, the notifications of the user and the favourites of the user.

**Unmet needs:** `unmet_needs.text` holds the client's own words, and `keyword` the trade word taken from them (one word). When the account is deleted, `lib/account/delete.ts` replaces the text **and the keyword** of every need of the user by an empty text. The row stays (governorate, status, date), and the admin list leaves it out because it has no keyword.

Limits of the unmet needs, fine for now: `listNeedGroups` reads every row (no page), `coverNeeds` reads every OPEN need inside a transaction, and the rate limit of `POST /api/needs` is kept in memory, so on Vercel each instance counts on its own. To revisit if the table grows.

**Kept:**

- the bookings and the reviews. They are shown with the name "Utilisateur supprimé" in the app, in
  place of the name of the user;
- the id of the user, so the links between bookings, reviews and the user still work.

**Rules:**

- A provider whose account is deleted is hidden from the search and the public pages.
- An `ADMIN` can not delete their own account this way.
- `name`, `email` and the provider profile `bio` / `phone` are required columns: the erased values are
  replaced by a fixed text or an empty text (decided in the server step of this task), not by `NULL`.

## Favourites

The table `favourites` (model `Favourite`) links a user to a provider they saved: `userId`, `providerId`
and `createdAt`. `providerId` is the id of the provider **profile** (the `id` that `/api/providers/{id}`
takes), not the id of the user. A user can save a provider only once (a unique index on
`userId` + `providerId`), and there is an index on `providerId`.

A favourite is only a link, so both foreign keys use `ON DELETE CASCADE`: it goes away with the user or with
the provider profile. Deleting an account does **not** delete the user row (it is anonymised, see the account
deletion code), so the cascade does not fire then: the code that deletes an account must delete the
favourites of that user itself.

## Trade requests

A trade request is a provider asking for a trade that is not in the list of categories yet. It is the
table `trade_requests` (migration `20261218190000_add_trade_request`, model `TradeRequest`):

| Field                    | Meaning                                            |
| ------------------------ | -------------------------------------------------- |
| `id`                     | cuid                                               |
| `providerId`             | the `ProviderProfile.id` of the provider who asks  |
| `text`                   | what the provider wrote (the trade they want)      |
| `status`                 | `PENDING` (default), `ACCEPTED` or `REFUSED`       |
| `reason`                 | optional text, for a refusal                       |
| `createdAt`, `updatedAt` | set by the database and Prisma                     |
| `decidedAt`              | optional: when the request was accepted or refused |

There is an index on `status` and one on `providerId`. The foreign key to `provider_profiles` is
`ON DELETE CASCADE`, like the services. The schema only stores the request: it does not create a
category when a request is accepted.

Account deletion (R17, PR #91, not merged yet) anonymises the user and keeps the row, so the cascade
does not fire and the `TradeRequest` rows of a deleted provider stay in the table.

## Unmet needs

An unmet need is something a client looked for and the app could not give (M31). It is the table
`unmet_needs` (migration `20261223100100_add_unmet_needs`, model `UnmetNeed`, enum `UnmetNeedStatus`):

| Field         | Meaning                                                                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | cuid                                                                                                                                                                  |
| `clientId`    | the `User.id` of the client who asked                                                                                                                                 |
| `text`        | what the client wrote, as written (200 characters at most)                                                                                                            |
| `keyword`     | what the need is about, it groups the same need: the chatbot's keyword, or the trade word of the text (the first word without the stop words; 100 characters at most) |
| `governorate` | optional, one of the 24 governorates in French (checked by the API)                                                                                                   |
| `status`      | `OPEN` (default) or `COVERED`                                                                                                                                         |
| `createdAt`   | set by the database                                                                                                                                                   |

There is an index on `(status, keyword)` and one on `clientId`. The foreign key to `users` is
`ON DELETE CASCADE`. A need becomes `COVERED` when an admin accepts a trade request that creates a
trade matching it (`lib/unmet-needs/cover.ts`): the trade name in French, Arabic or English, its slug, or a
keyword of the chatbot for that trade.

## Hosted database (TLS and pool size)

The server reads two optional variables (`server/lib/db-settings.ts`). The Prisma client and the seed use
them. With neither set, `DATABASE_URL` is used as it is: nothing changes for XAMPP, the tests and CI.

| Variable              | Values                                          | Meaning                                                                                                                   |
| --------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_SSL`        | unset or `false` (default), `true`, `no-verify` | `true`: TLS and the certificate of the server is checked. `no-verify`: TLS without the check (a self-signed certificate). |
| `DATABASE_POOL_LIMIT` | a positive whole number, unset by default       | The most connections one server instance opens. Unset = the default of the driver (10).                                   |

- A bad value stops the server when it starts. The message names the variable and never prints the
  database address or the value.
- When one of them is set, the address is split into host, port, user, password and database, so
  query parameters of `DATABASE_URL` (`?...`) are not read.
- **Vercel:** every server instance opens its own pool, so set `DATABASE_POOL_LIMIT=3` (a small hosted
  database accepts few connections in all). Leave `DATABASE_SSL` unset until you have tested a connection
  with it; Railway’s certificate is probably self-signed, so the value to try is `no-verify`.
- `prisma migrate deploy` and `prisma migrate status` read `DATABASE_URL` only: these two variables do not
  apply to them.

## Availability and time off

Two tables hold when a provider can work (migration `20261222110000_add_availability`):

- `weekly_availabilities` (`WeeklyAvailability`): the opening hours of the week. One row is one interval:
  `weekday` (0 to 6), `startMinute` and `endMinute`, in **minutes since midnight** (for example 9:00 is
  540 and 17:30 is 1050; `endMinute` can be 1440, the end of the day). The routes write at most one
  interval per weekday, but the database does not enforce it (no unique constraint). One interval per
  weekday means no lunch break for now.
- `time_offs` (`TimeOff`): a period when the provider is not available, from `from` to `to` (both
  `DATETIME(3)`), with an optional `reason` (text). A time off is a date range, not a weekday.

Both have a `providerId` (the `ProviderProfile.id`) with an index and a foreign key `ON DELETE CASCADE`,
like the services. The minutes are in the time zone of Tunis (`Africa/Tunis`), not in UTC, and `weekday` 0 is Sunday. The free slots route (`GET /api/providers/{id}/slots`) uses them; `POST /api/bookings` does not check them yet.

## Reset the database

To delete everything and start again from the migrations (all data is lost):

```bash
cd server
npx prisma migrate reset
```

This drops the database and applies the migrations again, but it does **not** run the seed, and it
recreates the database with the server's default collation (`utf8mb4_general_ci`). Afterwards, run:

```bash
mysql.exe -u root -e "ALTER DATABASE proxiservice CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
npx prisma db seed
```

(`mysql.exe` is in `C:\xampp\mysql\bin`; you can also run the `ALTER DATABASE` line in phpMyAdmin.)

## Troubleshooting

### Port 3306 is busy / MySQL stops right after starting

Another MySQL server is probably using port 3306 (for example the **MySQL80** Windows service from
a standalone MySQL install). XAMPP's MySQL then shuts down with "Bind on TCP/IP port ... address
already in use" in `C:\xampp\mysql\data\mysql_error.log`.

Check who owns the port:

```powershell
netstat -ano | findstr 3306
```

Stop the other service in an **administrator** PowerShell, then start MySQL again in XAMPP:

```powershell
Stop-Service MySQL80
```

To stop it from starting with Windows: `Set-Service MySQL80 -StartupType Manual`.

### MySQL is not started

If the XAMPP Control Panel shows MySQL as stopped, click **Start**. If it stops again, read the last
lines of `C:\xampp\mysql\data\mysql_error.log`.

### "Can't reach database server"

Prisma cannot connect. Check, in this order:

1. MySQL is running (green in the XAMPP Control Panel).
2. The `proxiservice` database exists (phpMyAdmin, left column).
3. `server/.env` exists and `DATABASE_URL` uses the right port (`3306` by default) and user.
4. Nothing else uses port 3306 (see above).
