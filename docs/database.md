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
| Client   | `client@proxiservice.tn`   | Owns the 12 sample bookings of Greater Tunis   |
| Provider | `provider@proxiservice.tn` | Ben Arous, 2 categories, 3 services, 3 reviews |

> **Local development only.** These accounts have a public password. Never run the seed against a
> production database.

What the seed creates:

- 8 categories (plumbing, electricity, ac-repair, carpentry, painting, cleaning, locksmith, appliances)
  with names in French, Arabic and English.
- 42 users and 35 provider profiles: the 3 demo accounts (client, provider, admin), 20 sample
  providers in Greater Tunis (`provider01@proxiservice.tn` to `provider20@proxiservice.tn`, same
  password) spread over 19 delegations, 14 providers outside Greater Tunis (`provider21@` to
  `provider34@proxiservice.tn`) and 5 clients outside Greater Tunis (`client.sfax@`, `client.sousse@`,
  `client.bizerte@`, `client.gabes@`, `client.nabeul@proxiservice.tn`), same password.
- Providers in 12 governorates: Tunis, Ariana, Ben Arous and Manouba, plus Nabeul (2), Sousse (2),
  Sfax (3), Bizerte (2), Gabès (2), Monastir, Kairouan and Mahdia (1 each), with varied trades.
- 90 services with prices in DT (57 in Greater Tunis, 33 outside).
- 17 bookings: the demo client and provider have one in every status (`PENDING`, `ACCEPTED`,
  `DECLINED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) plus 2 more `COMPLETED`; 4 other providers
  have one `COMPLETED` booking each; and 5 bookings between the clients and the providers outside
  Greater Tunis (2 `COMPLETED`, 1 `ACCEPTED`, 2 `PENDING`), with the position of the job.
- 9 reviews, one per `COMPLETED` booking. `ratingAvg` and `ratingCount` of every provider are
  computed from them (the demo provider has 4.67 and 3).

Coordinates of the sample providers of Greater Tunis are random points within about 2 km of a
delegation centre. The 27 delegations of Greater Tunis (Tunis, Ariana, Ben Arous and Manouba) and their
centre coordinates are in `server/prisma/data/delegations.ts`. The data outside Greater Tunis is
written out by hand in `server/prisma/data/sample-regional.ts`: points in each town, main streets with
made-up house numbers. The seed derives the governorate and the area of every position with the same
code as the API and stops if one is not in the expected governorate. Names and phone numbers are made
up, not real.

## Positions and governorates

The app covers **all of Tunisia** (task R28). A place is stored as an exact position, and the
governorate and a display name are derived from it by the server (`server/lib/geo/`). The app never
sends them.

| Table               | Column        | Type                | Meaning                                                    |
| ------------------- | ------------- | ------------------- | ---------------------------------------------------------- |
| `provider_profiles` | `latitude`    | `DOUBLE NULL`       | The base of the provider (where they work from)            |
| `provider_profiles` | `longitude`   | `DOUBLE NULL`       |                                                            |
| `provider_profiles` | `governorate` | `ENUM(...) NULL`    | One of the 24 governorates, derived from the position      |
| `provider_profiles` | `area`        | `VARCHAR(191) NULL` | Name to show: the delegation in Greater Tunis, else a town |
| `bookings`          | `latitude`    | `DOUBLE NULL`       | The place of the job, sent by the client                   |
| `bookings`          | `longitude`   | `DOUBLE NULL`       |                                                            |
| `bookings`          | `governorate` | `ENUM(...) NULL`    | Derived from the position of the job                       |
| `bookings`          | `area`        | `VARCHAR(191) NULL` | Derived from the position of the job                       |

- The enum `Governorate` has the 24 codes: `TUNIS`, `ARIANA`, `BEN_AROUS`, `MANOUBA`, `NABEUL`,
  `ZAGHOUAN`, `BIZERTE`, `BEJA`, `JENDOUBA`, `KEF`, `SILIANA`, `SOUSSE`, `MONASTIR`, `MAHDIA`,
  `SFAX`, `KAIROUAN`, `KASSERINE`, `SIDI_BOUZID`, `GABES`, `MEDENINE`, `TATAOUINE`, `GAFSA`,
  `TOZEUR`, `KEBILI`. Both tables have an index on `governorate` (search filter, admin stats).
- The old column `provider_profiles.delegation` is gone. The API still sends a `delegation` field
  (the value of `area`) until the apps read `area` (see the API contract).
- Old bookings have no position: the four columns are `NULL`.
- Deleting an account erases the position of the profile (`latitude`, `longitude`) but keeps
  `governorate` and `area`, like the old `delegation` was kept: they only name a town or a
  delegation.

**Approximate.** No border data exists in the repository, so nothing here uses real borders:

- "In Tunisia" is a rectangle around the country: latitude 30.2 to 37.6, longitude 7.5 to 11.65. A
  point outside it is refused (`400 OUTSIDE_TUNISIA`). It still accepts a strip of Algeria, of Libya
  and of the sea inside the rectangle.
- The governorate is the one of the **nearest reference point**: the 27 delegation centres of Greater
  Tunis (`prisma/data/delegations.ts`) and the main town of each of the 20 other governorates. Near
  the border between two governorates the answer can be wrong.

Replace both with real boundaries (polygons from an official source) when they are added to the repo.

**Coordinates to verify.** The main town of each governorate, as used in
`server/lib/geo/governorates.ts` (centre of the town, 4 decimals). Tunis, Ariana, Ben Arous and
Manouba are listed too, but for them the 27 delegation centres are used.

| Code          | Main town   | Latitude | Longitude |
| ------------- | ----------- | -------- | --------- |
| `TUNIS`       | Tunis       | 36.8065  | 10.1815   |
| `ARIANA`      | Ariana      | 36.8625  | 10.1956   |
| `BEN_AROUS`   | Ben Arous   | 36.7531  | 10.2189   |
| `MANOUBA`     | Manouba     | 36.8101  | 10.0956   |
| `NABEUL`      | Nabeul      | 36.4561  | 10.7376   |
| `ZAGHOUAN`    | Zaghouan    | 36.4029  | 10.1429   |
| `BIZERTE`     | Bizerte     | 37.2744  | 9.8739    |
| `BEJA`        | Béja        | 36.7256  | 9.1817    |
| `JENDOUBA`    | Jendouba    | 36.5011  | 8.7802    |
| `KEF`         | Le Kef      | 36.1742  | 8.7049    |
| `SILIANA`     | Siliana     | 36.0849  | 9.3708    |
| `SOUSSE`      | Sousse      | 35.8256  | 10.6360   |
| `MONASTIR`    | Monastir    | 35.7643  | 10.8113   |
| `MAHDIA`      | Mahdia      | 35.5047  | 11.0622   |
| `SFAX`        | Sfax        | 34.7406  | 10.7603   |
| `KAIROUAN`    | Kairouan    | 35.6781  | 10.0963   |
| `KASSERINE`   | Kasserine   | 35.1676  | 8.8365    |
| `SIDI_BOUZID` | Sidi Bouzid | 35.0382  | 9.4849    |
| `GABES`       | Gabès       | 33.8815  | 10.0982   |
| `MEDENINE`    | Médenine    | 33.3549  | 10.5055   |
| `TATAOUINE`   | Tataouine   | 32.9297  | 10.4518   |
| `GAFSA`       | Gafsa       | 34.4250  | 8.7842    |
| `TOZEUR`      | Tozeur      | 33.9197  | 8.1335    |
| `KEBILI`      | Kébili      | 33.7044  | 8.9690    |

### The migration `all_tunisia_positions`

`server/prisma/migrations/20261222120000_all_tunisia_positions/migration.sql` keeps the existing data:

1. Adds the new columns, all nullable: `governorate` and `area` on `provider_profiles`; `latitude`,
   `longitude`, `governorate` and `area` on `bookings`.
2. Copies the data: each of the 27 delegations becomes its `area` and its governorate; a profile
   without a position gets the centre of its delegation. An empty or unknown delegation gives `NULL`.
3. Adds the two indexes on `governorate`.
4. Last, drops the index and the column `provider_profiles.delegation`.

It was written without a database (from `prisma migrate diff` and by hand). Review it, then apply it
with `npx prisma migrate deploy` (it does not reset anything), and run the seed again if you want the
new demo data.

## Service area (R15)

A provider can say where it works, instead of only a point: `provider_profiles.serviceArea`
(migration `20270102120000_add_provider_service_area`), `JSON NULL`. It only adds a column: no data
changes, and every existing provider has `NULL`.

| Value                                                        | Meaning                                                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `NULL`                                                       | No area: the search uses the radius around the client and the base position, as before      |
| `{ "type": "circle", "center": [lng, lat], "radiusKm": 12 }` | A circle, 5 to 50 km                                                                        |
| `{ "type": "Polygon", "coordinates": [[[lng, lat], ...]] }`  | A GeoJSON polygon: one ring, closed (the last point is the first), 3 to 50 different points |

The order is GeoJSON's: longitude first. The server checks the shape and that the area is in Tunisia
(`server/lib/validation/service-area.ts`); the app never writes the column directly. The area is
where the provider works, so it is erased with the position when the account is deleted.

## Deleting an account

A user can delete their own account (task R17). The row of `users` is **not removed**: the personal data
is erased and `users.deletedAt` is set to the time of the deletion. `deletedAt` is `NULL` for every
active account. This keeps the bookings and the reviews that other people rely on.

**Erased:**

- name, email, phone (`users.phone` is nullable for this reason) and the password hash: the account can
  not be used to log in again;
- the bio and the photo of a provider (there is no photo column yet: it is erased when it exists), and
  the latitude, the longitude and the service area of its profile (where it works);
- the chat messages and conversations of the user, the notifications of the user and the favourites of the user.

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

## Indexes

Most queries filter on an id, a unique column or a foreign key. MariaDB (InnoDB) gives every foreign
key column an index of its own when the migration does not create one, so those are not missing.
R32 (migration `20270102110000_add_booking_created_at_index`) added the one index that a query had
none for:

| Index                 | Query                                                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `bookings(createdAt)` | the admin overview counts the bookings made in each week: `bookings WHERE createdAt >= ? AND createdAt < ?` (`server/lib/admin/stats.ts`) |

Left without an index on purpose: the search sorted by rating (`ORDER BY ratingAvg DESC, ratingCount
DESC, id ASC`, the directions are mixed, so an index would not remove the sort on every MariaDB
version), and the statistics that read every row anyway (counts by role or status, the average time
to close a report). No speed was measured.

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
