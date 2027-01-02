# API contract: authentication, provider profile, bookings, reviews and notifications

The routes below are the agreement between the app (`mobile/`) and the API (`server/`). The
authentication routes are built in M6 (register first, then login and me); the other routes are not
implemented yet. The booking statuses and who can change them are described in
[bookings.md](bookings.md).

## Conventions

- Base URL: the value of `EXPO_PUBLIC_API_URL`. All paths start with `/api`.
- Requests and responses are JSON (`Content-Type: application/json`).
- Routes that need a login read the header `Authorization: Bearer <token>`. The token comes from
  `POST /api/auth/register` or `POST /api/auth/login` (see [Authentication](#authentication)).
- IDs are strings.
- Dates are ISO 8601 strings in UTC, for example `2026-12-08T09:30:00.000Z`.
- `providerId` is the ID of the provider **profile**, not the ID of the provider's user account.
- "Own booking" means: for a client, a booking they created; for a provider, a booking sent to their
  profile.

### Pagination

List routes accept two query parameters and answer with `items`, `page`, `limit` and `total`.

| Parameter | Type    | Default | Rule         |
| --------- | ------- | ------- | ------------ |
| `page`    | integer | `1`     | 1 or more    |
| `limit`   | integer | `20`    | from 1 to 50 |

### Errors

Every error has the same shape. `fields` is present only for validation errors.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some fields are invalid.",
    "fields": {
      "address": "Required",
      "scheduledAt": "Must be a valid ISO 8601 date"
    }
  }
}
```

| HTTP | `code`                   | When                                                                                                              |
| ---- | ------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| 400  | `VALIDATION_ERROR`       | The body or a query parameter is missing, has the wrong type or breaks a rule                                     |
| 400  | `INVALID_SLOT`           | A booking time that is not a bookable slot (see Create a booking)                                                 |
| 400  | `OUT_OF_RANGE`           | A booking day in the past or more than 28 days ahead                                                              |
| 401  | `UNAUTHENTICATED`        | No token, or the token is invalid or expired                                                                      |
| 401  | `INVALID_CREDENTIALS`    | Login with a wrong email or a wrong password                                                                      |
| 403  | `FORBIDDEN`              | The user's role is not allowed to do this                                                                         |
| 403  | `ACCOUNT_SUSPENDED`      | Login of a provider that an admin suspended, or of a user suspended by the warning steps (the password was right) |
| 404  | `NOT_FOUND`              | The resource does not exist, or it belongs to someone else                                                        |
| 409  | `CONFIRMATION_REQUIRED`  | A client who must confirm each booking sent one without `confirmed: true`                                         |
| 409  | `EMAIL_TAKEN`            | Register with an email that already has an account                                                                |
| 409  | `SLOT_TAKEN`             | The provider already has an active booking at that time                                                           |
| 409  | `INVALID_TRANSITION`     | The booking (or the provider, for an admin) cannot go from its status to the requested one                        |
| 409  | `BOOKING_TOO_EARLY`      | A job cannot be started before the day of the booking                                                             |
| 409  | `BOOKING_NOT_REPORTABLE` | A report was sent for a booking that was never accepted                                                           |
| 409  | `REPORT_ALREADY_EXISTS`  | The caller already has an open report about this booking                                                          |
| 409  | `BOOKING_NOT_COMPLETED`  | A review was sent for a booking that is not `COMPLETED`                                                           |
| 409  | `REVIEW_ALREADY_EXISTS`  | The booking already has a review                                                                                  |
| 500  | `INTERNAL_ERROR`         | A change and its log could not be saved: nothing was changed (see Admin)                                          |

| HTTP | `code`                   | When                                                                                       |
| ---- | ------------------------ | ------------------------------------------------------------------------------------------ |
| 400  | `VALIDATION_ERROR`       | The body or a query parameter is missing, has the wrong type or breaks a rule              |
| 400  | `INVALID_SLOT`           | A booking time that is not a bookable slot (see Create a booking)                          |
| 400  | `OUT_OF_RANGE`           | A booking day in the past or more than 28 days ahead                                       |
| 401  | `UNAUTHENTICATED`        | No token, or the token is invalid or expired                                               |
| 401  | `INVALID_CREDENTIALS`    | Login with a wrong email or a wrong password                                               |
| 403  | `FORBIDDEN`              | The user's role is not allowed to do this                                                  |
| 403  | `ACCOUNT_SUSPENDED`      | Login of a provider that an admin suspended (the password was right)                       |
| 404  | `NOT_FOUND`              | The resource does not exist, or it belongs to someone else                                 |
| 409  | `EMAIL_TAKEN`            | Register with an email that already has an account                                         |
| 409  | `SLOT_TAKEN`             | The provider already has an active booking at that time                                    |
| 409  | `PROVIDER_PAUSED`        | A booking request to a provider who is "En pause" (see [Provider pause](#provider-pause))  |
| 409  | `INVALID_TRANSITION`     | The booking (or the provider, for an admin) cannot go from its status to the requested one |
| 409  | `REQUEST_EXPIRED`        | The provider answers a request that was not answered in time                               |
| 409  | `BOOKING_TOO_EARLY`      | A job cannot be started before the day of the booking                                      |
| 409  | `BOOKING_NOT_REPORTABLE` | A report was sent for a booking that was never accepted                                    |
| 409  | `REPORT_ALREADY_EXISTS`  | The caller already has an open report about this booking                                   |
| 409  | `BOOKING_NOT_COMPLETED`  | A review was sent for a booking that is not `COMPLETED`                                    |
| 409  | `REVIEW_ALREADY_EXISTS`  | The booking already has a review                                                           |
| 429  | `RATE_LIMITED`           | Too many requests: wait `Retry-After` seconds (see [Chat](#chat))                          |
| 500  | `INTERNAL_ERROR`         | A change and its log could not be saved: nothing was changed (see Admin)                   |

The `message` is in English and meant for developers. The app shows its own translated text, chosen
from `code`.

## Authentication

| Method | Path                 | Who can call it  |
| ------ | -------------------- | ---------------- |
| `POST` | `/api/auth/register` | Anyone           |
| `POST` | `/api/auth/login`    | Anyone           |
| `GET`  | `/api/auth/me`       | Anyone logged in |

Register or log in to get a **token**, and send it in the header `Authorization: Bearer <token>` on
every route that needs a login. A token is valid for **7 days**; after that the user logs in again.

**There is no logout route.** A token is a signed JWT that the server does not store, so logging out
is done by the app: it deletes the token from secure storage (`expo-secure-store`).

The answers that carry a token, a user or an authentication error are never cached
(`Cache-Control: no-store`). No answer ever contains the password or its hash.

### The user object

```json
{
  "id": "cm4us0001",
  "name": "Amine Gharbi",
  "email": "client@proxiservice.tn",
  "phone": "+21622123456",
  "role": "CLIENT",
  "createdAt": "2026-12-01T10:00:00.000Z"
}
```

| Field       | Type           | Notes                                                                                      |
| ----------- | -------------- | ------------------------------------------------------------------------------------------ |
| `id`        | string         | The ID of the user account (not of the provider profile)                                   |
| `name`      | string         |                                                                                            |
| `email`     | string         | Always lowercase                                                                           |
| `phone`     | string or null | `+216` followed by 8 digits. `null` only for a deleted account, which can not log in (R17) |
| `role`      | string         | `CLIENT`, `PROVIDER` or `ADMIN`                                                            |
| `createdAt` | string         | ISO 8601 date                                                                              |

### Register

`POST /api/auth/register` (anyone)

| Field         | Type    | Required     | Rule                                                                                                                                                                                                                                                                       |
| ------------- | ------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`        | string  | yes          | 2 to 60 characters (spaces around are removed)                                                                                                                                                                                                                             |
| `email`       | string  | yes          | A valid email, 254 characters at most. It is stored in lowercase                                                                                                                                                                                                           |
| `phone`       | string  | yes          | A Tunisian number: 8 digits starting with 2 to 9, with or without `+216`. Spaces, dots and dashes are allowed (`22 123 456`, `+216 22123456`). Stored as `+216XXXXXXXX`                                                                                                    |
| `password`    | string  | yes          | At least 8 characters, with at least one letter and one digit, and **at most 72 bytes** (a letter with an accent or an Arabic letter counts for 2 bytes)                                                                                                                   |
| `role`        | string  | yes          | `CLIENT` or `PROVIDER` (nobody can register as `ADMIN`: admin accounts are made by the seed)                                                                                                                                                                               |
| `acceptTerms` | boolean | no (for now) | `true` when the user accepts the terms of use and the privacy policy (`docs/legal`); `false` is a 400. Optional until the sign-up screen sends it: without it the account is created and `users.termsAcceptedAt` stays `NULL`. With `true` the server saves the date there |

```json
{
  "name": "Amine Gharbi",
  "email": "client@proxiservice.tn",
  "phone": "22 123 456",
  "password": "Demo1234",
  "role": "CLIENT",
  "acceptTerms": true
}
```

Fields that are not listed are ignored.

Success: `201` with `{ "token": "<jwt>", "user": <user object> }`. The new user is logged in.

A user who registers as `PROVIDER` also gets an empty provider profile (no bio, no delegation, no
services yet). The provider is not listed by `GET /api/providers` until an admin approves it
(`status` `APPROVED`) and the profile has at least one service.

| Error                  | When                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | A field is missing or breaks a rule (`acceptTerms` is `false`); or the body is not valid JSON (`fields.body`) |
| 409 `EMAIL_TAKEN`      | An account with this email already exists                                                                     |

### Log in

`POST /api/auth/login` (anyone)

| Field      | Type   | Required | Rule                            |
| ---------- | ------ | -------- | ------------------------------- |
| `email`    | string | yes      | A valid email (case is ignored) |
| `password` | string | yes      | Not empty, 72 bytes at most     |

```json
{ "email": "client@proxiservice.tn", "password": "Demo1234" }
```

Success: `200` with `{ "token": "<jwt>", "user": <user object> }`.

The server gives the same answer whether the email does not exist or the password is wrong, so the
answer does not tell who has an account. It takes about the same time too. The answer is always
`401` with `{ "error": { "code": "INVALID_CREDENTIALS", "message": "Wrong email or password." } }`:
the app shows its own translated text, chosen from `code`.

The password is compared exactly: spaces and capital letters count. The email is not case sensitive.

| Error                     | When                                                                           |
| ------------------------- | ------------------------------------------------------------------------------ |
| 400 `VALIDATION_ERROR`    | A field is missing or malformed; or the body is not valid JSON (`fields.body`) |
| 401 `INVALID_CREDENTIALS` | Wrong email or wrong password                                                  |
| 403 `ACCOUNT_SUSPENDED`   | The password is right, but an admin suspended this provider                    |

A provider whose profile is `PENDING` (waiting for an admin) can log in, to complete the profile. A
`SUSPENDED` one can not: the 403 is only sent after the password was checked, so a wrong password is
still the same 401 for everybody. The app shows its own text for `ACCOUNT_SUSPENDED`.

### Current user

`GET /api/auth/me` (anyone logged in). Send `Authorization: Bearer <token>`.

No body. Success: `200` with `{ "user": <user object> }`. The user is read from the database, so
`role` is the current one. The response is `Cache-Control: no-store`.

| Error                 | When                                                           |
| --------------------- | -------------------------------------------------------------- |
| 401 `UNAUTHENTICATED` | No token, an invalid or expired token, or the user was deleted |

A user who deleted their account (see [Delete my account](#delete-my-account)) gets this 401 too,
with the token they already hold. A provider that an admin suspended also gets this 401 on every route: the app then signs them out, and the login answers 403 `ACCOUNT_SUSPENDED`.

The 401 is always the same, whatever is wrong with the token: message `Not logged in.` and header
`WWW-Authenticate: Bearer`. A server without `JWT_SECRET` answers a
server error, not a 401.

### Protecting a route (for the people who write routes)

Two guards in `server/lib/auth/guards.ts`, exported from `@/lib/auth`. Each one returns either
`{ user }` or a ready `Response` that the route sends back unchanged:

```ts
const auth = await requireRole(request, 'PROVIDER'); // or requireUser(request)
if (auth instanceof Response) return auth;
const { user } = auth; // the six safe fields, the role read from the database
```

| Guard                            | Who passes                             | Error answers                                                           |
| -------------------------------- | -------------------------------------- | ----------------------------------------------------------------------- |
| `requireUser(request)`           | Anyone logged in                       | 401 `UNAUTHENTICATED`                                                   |
| `requireRole(request, ...roles)` | A logged-in user with one of the roles | 401 `UNAUTHENTICATED`; 403 `FORBIDDEN` when the role is not in the list |

The 403 is `{ "error": { "code": "FORBIDDEN", "message": "You don't have access to this." } }`,
with `Cache-Control: no-store`. A user who is not logged in always gets the 401, never the 403. The
role is read from the database at each request, so a role that was changed applies at once, even to
a token that was signed before.

### Delete my account

`DELETE /api/account` (a `CLIENT` or a `PROVIDER`; an `ADMIN` gets 403). Send `Authorization: Bearer <token>`.

| Field      | Type   | Required | Rule                                           |
| ---------- | ------ | -------- | ---------------------------------------------- |
| `password` | string | yes      | The current password of the account, not empty |

```json
{ "password": "Demo1234" }
```

Success: `200` with `{ "deleted": true }` (`Cache-Control: no-store`). Everything is done in one
transaction. If one step fails, nothing is changed.

1. The password is checked.
2. The bookings of the user that are still to come (`PENDING` or `ACCEPTED`, with a `scheduledAt` in
   the future), as a client or as a provider, become `CANCELLED`. The other person is **not**
   notified yet: the notification routes are not written. Past bookings, `IN_PROGRESS` and finished ones
   are kept as they are.
3. The chat messages and conversations of the user are deleted, and so are the user's own
   notifications.
4. A provider profile is hidden: `status` becomes `SUSPENDED` (the search only lists `APPROVED`), and
   `bio` and `phone` of the profile become an empty text, and `latitude` and `longitude` become `null`.
   An admin can not approve it again.
5. The account is anonymised: `name` is `Utilisateur supprimé`, `email` is
   `deleted-<id>@deleted.invalid`, `phone` is `null`, the password hash is a random value, and
   `deletedAt` is the time of the deletion. The row stays, so the bookings and the reviews that point
   to it stay too.

| Error                  | When                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | The body is not a JSON object, `password` is missing, or it is wrong (`fields.password`) |
| 401 `UNAUTHENTICATED`  | No token, an invalid token, or the account is already deleted                            |
| 403 `FORBIDDEN`        | The user is an `ADMIN`                                                                   |

After the deletion, the old token gets 401 on every route, and `POST /api/auth/login` answers 401
`INVALID_CREDENTIALS` for the old email: a deleted account can not log in again.

## Taken slots

| Method | Path                              | Who can call it   |
| ------ | --------------------------------- | ----------------- |
| `GET`  | `/api/providers/{id}/taken-slots` | Anyone (no login) |

`GET /api/providers/{id}/taken-slots?day=2026-12-24` gives the times of that day (in Tunisia time) that
are already booked, so that the app does not offer them. A time is taken by a `PENDING`, `ACCEPTED`
or `IN_PROGRESS` booking. The answer never says who booked.

```json
{ "day": "2026-12-24", "taken": ["2026-12-24T08:00:00.000Z"] }
```

| Error                  | When                                             |
| ---------------------- | ------------------------------------------------ |
| 400 `VALIDATION_ERROR` | `day` is missing or is not a date                |
| 404 `NOT_FOUND`        | The provider does not exist or is not `APPROVED` |

## Search order

`GET /api/providers?sort=distance|rating|price|best` (no login). Without `sort` the order is the nearest
first when `lat` and `lng` are sent, otherwise the best rated first.

`sort=best` is the **smart ranking** (M16): a score from 0 to 1, the best first, equal scores by id so
the order never changes between two calls. It adds up distance (0.35, closer is better, 0 at 30 km),
rating (0.40), then three optional signals (response time 0.10, available today 0.10, completion rate
0.05). A value we do not have (no `lat` and `lng`, no data yet) is left out and the other weights are
scaled up: missing data is neither a bonus nor a penalty. The rating is a Bayesian average (5 imaginary
reviews at the average of the providers found, or at 4.0 when they have fewer than 50 reviews together), so one 5-star review does not beat forty reviews
at 4.8. `sort=best` works without `lat` and `lng`.

With `sort=best` each item also has `reasons`, a list of `near` (3 km or less), `top_rated` (4.5 or more
with at least 5 reviews) and `available_today`. The app turns them into short labels. The response
time, availability and completion rate are not read from the database yet, so for now the score is made
of distance and rating.

A badge bonus is ready in `server/lib/search/ranking.ts` (`badgeBonus`, 0.05 at most) and is **off**: its
default is 0 and nothing sets it.

## Public provider

| Method | Path                  | Who can call it   |
| ------ | --------------------- | ----------------- |
| `GET`  | `/api/providers/{id}` | Anyone (no login) |

The public page of one provider (`id` is the id of the provider **profile**). Success: `200` with the
same object as an item of `GET /api/providers`, with the `description` of each service added:

```json
{
  "id": "cm4pp0001",
  "name": "Sami Trabelsi",
  "bio": "Plombier depuis 10 ans.",
  "delegation": "Ben Arous",
  "latitude": 36.7517,
  "longitude": 10.2245,
  "ratingAvg": 4.67,
  "ratingCount": 3,
  "paused": false,
  "pausedUntil": null,
  "categories": [
    {
      "slug": "plumbing",
      "nameFr": "Plomberie",
      "nameAr": "سباكة",
      "nameEn": "Plumbing",
      "icon": "droplet"
    }
  ],
  "services": [
    {
      "id": "cm4sv0001",
      "title": "Réparation de fuite",
      "description": "Fuite sous évier.",
      "priceMin": 40,
      "priceMax": 80,
      "durationMin": 60
    }
  ],
  "ratingBreakdown": [
    { "stars": 5, "count": 2 },
    { "stars": 4, "count": 1 },
    { "stars": 3, "count": 0 },
    { "stars": 2, "count": 0 },
    { "stars": 1, "count": 0 }
  ],
  "reviews": [
    {
      "id": "cm4rv0001",
      "rating": 5,
      "comment": "Travail rapide et propre.",
      "authorName": "Leila",
      "createdAt": "2026-12-08T12:00:00.000Z"
    }
  ]
}
```

- Only an `APPROVED` provider with **at least one service** is visible: the same rule as the search.
- `ratingBreakdown` has one entry per star, from 5 to 1, with the number of reviews that gave it (0
  when none): these are the bars of the page. `reviews` are the **10 latest** reviews, newest first
  (`[]` when there is none). Each has only `id`, `rating`, `comment`, `authorName` and `createdAt`.
  `authorName` is the **first name** of the client only: never the full name or the email.
- This is a short version for the page of one provider. The full list, with pages and photos, is
  [List a provider's reviews](#list-a-providers-reviews) (`GET /api/providers/{id}/reviews`).
- Each service of this page has a `description` (`""` when empty). The items of `GET /api/providers`
  do not have it.
- `latitude` and `longitude` can be `null`. `priceMin`, `priceMax` (in DT) and `durationMin` (in
  minutes) can be `null`. `services` are sorted by title and `categories` by French name.
- The phone, the email and the password hash are **never** in the answer.
- `paused` is `true` while the provider is "En pause" (see [Provider pause](#provider-pause)). The page
  still opens, but the provider can not be booked: the app shows "Indisponible pour le moment" and
  turns the booking button off. `pausedUntil` is the end of the pause (ISO date), or `null` when there
  is none (not paused, or paused "until I come back"). These two fields are only on this page, not on
  the items of `GET /api/providers`.

| Error           | When                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------- |
| 404 `NOT_FOUND` | The id does not exist, or the provider is not listed (`PENDING`, `SUSPENDED`, no service) |

## Slots of a provider

| Method | Path                        | Who can call it   |
| ------ | --------------------------- | ----------------- |
| `GET`  | `/api/providers/{id}/slots` | Anyone (no login) |

**All** the 30-minute slots of one provider on one day, each **free** or **busy** (`id` is the id of the provider **profile**, like
for `GET /api/providers/{id}`). The query is `?date=YYYY-MM-DD`, required: a date that exists in the
calendar, the day **in Tunis**. Success: `200`, `Cache-Control: no-store`:

```json
{
  "providerId": "cm4pp0001",
  "date": "2026-12-21",
  "timeZone": "Africa/Tunis",
  "slots": [
    { "start": "2026-12-21T08:00:00.000Z", "end": "2026-12-21T08:30:00.000Z", "status": "busy" },
    { "start": "2026-12-21T08:30:00.000Z", "end": "2026-12-21T09:00:00.000Z", "status": "free" }
  ]
}
```

`start` and `end` are ISO 8601 strings in UTC (9:00 in Tunis is `08:00:00.000Z`). Every slot of the day is
listed, sorted by `start`, with a `status`: `"free"` (it can be booked) or `"busy"` (it can not). How they are
made:

- The weekly hours of the weekday of `date` (`weekday` 0 is Sunday, 1 is Monday...), read as minutes in
  the **time zone of Tunis** (`Africa/Tunis`, through `Intl`: no fixed offset), cut into 30-minute slots
  from the start of each interval (the same 30-minute step as the booking form and `POST /api/bookings`).
  A last part shorter than 30 minutes is dropped.
- A slot is `busy` when a **time off** overlaps it, when a booking in status `PENDING`, `ACCEPTED` or
  `IN_PROGRESS` has its `scheduledAt` inside it (a booking has no duration; `DECLINED`, `CANCELLED` and
  `COMPLETED` bookings do not count), or when it has already started (so a day in the past is all `busy`).
  Any other slot is `free`.
- No weekly hours for that weekday means `"slots": []`. A provider who never set their hours has no slot.

| Error                  | When                                                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `date` is missing or is not a real date like `2026-12-21` (`fields.date`)                                                  |
| 404 `NOT_FOUND`        | The provider does not exist or is not listed (not `APPROVED`, or no service): the same answer as `GET /api/providers/{id}` |

The route only reads. `POST /api/bookings` does not check these slots yet: it only refuses a second
active booking at exactly the same `scheduledAt`.

## Admin

Every route under `/api/admin/` is for admins only. The rules are the same for all of them:

- The caller must be logged in (`Authorization: Bearer <token>`) **and have the role `ADMIN`**. There
  is no middleware: each route starts with `requireRole(request, 'ADMIN')` (see "Protecting a
  route"), before it reads the body or the database. A test (`server/tests/admin/guard.test.ts`)
  fails when a route in that folder does not.
- Not logged in: 401 `UNAUTHENTICATED`. Logged in with another role (a client, a provider): 403
  `FORBIDDEN`. An admin is the only role that passes, and an admin is not allowed on the routes of
  clients or providers.
- Every answer is `Cache-Control: no-store`.
- Admin accounts can not be created through the API (register refuses `ADMIN`): the seed creates the
  demo admin `admin@proxiservice.tn`.
- The routes of the reports (list, handle) are in "Reports" below.

| Method  | Path                        | What it does                        |
| ------- | --------------------------- | ----------------------------------- |
| `GET`   | `/api/admin/stats`          | The numbers of the overview screen  |
| `GET`   | `/api/admin/providers`      | The providers, with their status    |
| `PATCH` | `/api/admin/providers/[id]` | Approve or suspend a provider       |
| `GET`   | `/api/admin/log`            | The log of what the admins did      |
| `GET`   | `/api/admin/reports`        | The reports of the clients          |
| `PATCH` | `/api/admin/reports/[id]`   | Handle a report (change its status) |

### Stats

`GET /api/admin/stats?period=7d` (admin only). `period` is `7d`, `30d` or `12m`; without it, `7d`. Any
other value (an empty one too) is a `400 VALIDATION_ERROR` with `fields.period`. A client or a provider
gets `403 FORBIDDEN`. Success: `200` with `{ "stats": { ... } }`. Everything is counted by the database,
read-only, and nothing personal is in the answer (no name, email, phone or address).
The fields before `period` are about **all time** and do not change with `period`. Every key is always present: a value with nothing to count is
`0` (or `null` for the average of no review).

```json
{
  "stats": {
    "users": { "total": 23, "clients": 1, "providers": 21, "admins": 1 },
    "providers": { "pending": 0, "approved": 21, "suspended": 0 },
    "reviews": { "count": 7, "average": 4.3 },
    "bookings": {
      "thisWeek": 3,
      "byStatus": {
        "PENDING": 1,
        "ACCEPTED": 1,
        "DECLINED": 1,
        "IN_PROGRESS": 1,
        "COMPLETED": 7,
        "CANCELLED": 1,
        "EXPIRED": 0
      }
    },
    "reports": { "open": 2, "avgResolutionDays": 1.6 },
    "bookingsPerWeek": [
      { "weekStart": "2026-10-19", "count": 0 },
      { "weekStart": "2026-10-26", "count": 0 },
      { "weekStart": "2026-11-02", "count": 0 },
      { "weekStart": "2026-11-09", "count": 2 },
      { "weekStart": "2026-11-16", "count": 4 },
      { "weekStart": "2026-11-23", "count": 1 },
      { "weekStart": "2026-11-30", "count": 5 },
      { "weekStart": "2026-12-07", "count": 3 }
    ],
    "period": {
      "period": "7d",
      "unit": "day",
      "from": "2026-12-03",
      "to": "2026-12-09",
      "newClients": 4,
      "newProviders": 1,
      "pendingProviders": 2,
      "bookings": {
        "total": 6,
        "byStatus": {
          "PENDING": 1,
          "ACCEPTED": 1,
          "DECLINED": 0,
          "IN_PROGRESS": 0,
          "COMPLETED": 3,
          "CANCELLED": 1
        },
        "completionRate": 50,
        "cancellationRate": 16.7,
        "series": [
          {
            "start": "2026-12-03",
            "total": 1,
            "byStatus": {
              "PENDING": 0,
              "ACCEPTED": 0,
              "DECLINED": 0,
              "IN_PROGRESS": 0,
              "COMPLETED": 1,
              "CANCELLED": 0
            }
          }
        ]
      },
      "topTrades": [
        {
          "slug": "plumbing",
          "nameFr": "Plomberie",
          "nameAr": "سباكة",
          "nameEn": "Plumbing",
          "icon": "droplet",
          "bookings": 3
        }
      ],
      "topDelegations": [{ "delegation": "Ben Arous", "bookings": 2 }],
      "reports": { "open": 2, "resolved": 1, "avgResolutionDays": 0.5 }
    }
  }
}
```

(The example shows one item of `series`; a `7d` answer has 7.)

| Field                         | Meaning                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| `users`                       | Accounts by role (`total` is the sum)                                                        |
| `providers`                   | Provider profiles by validation status                                                       |
| `reviews`                     | Number of reviews, and the average rating rounded to 1 decimal (`null` when there is none)   |
| `bookings.byStatus`           | Bookings by status, the seven values of `BookingStatus`                                      |
| `bookings.thisWeek`           | Bookings **made** this week (`createdAt`); it is the last item of `bookingsPerWeek`          |
| `reports.open`                | Reports still to handle: status `OPEN` or `IN_REVIEW`                                        |
| `reports.avgResolutionDays`   | Average days from the creation of a closed report to its closing, 1 decimal (`null` if none) |
| `bookingsPerWeek`             | The last 8 weeks, **oldest first**, with `0` for a week without a booking                    |
| `bookingsPerWeek[].weekStart` | The Monday of the week, `YYYY-MM-DD`                                                         |

A week starts on **Monday at 00:00 in Tunis time (Africa/Tunis)**, not in UTC: a booking made on
Sunday at 23:59 in Tunis is in the old week, one made on Monday at 00:00 is in the new one.

**The period** (`stats.period`). Days start at midnight in Tunis, and a period ends at the end of today
in Tunis:

| `period` | The period                                 | `unit`  | `series`                                                              |
| -------- | ------------------------------------------ | ------- | --------------------------------------------------------------------- |
| `7d`     | The last 7 days, today included            | `day`   | 7 days                                                                |
| `30d`    | The last 30 days, today included           | `week`  | One per week (Monday), 5 or 6; the first week only counts from `from` |
| `12m`    | This month and the 11 before, from the 1st | `month` | 12 months                                                             |

The items of `series` touch each other and cover the whole period, oldest first: their `total`s add up
to `bookings.total`. `series[].start` is the first day of the item (`YYYY-MM-DD`): the day, the Monday
of the week, or the 1st of the month.

| Field                                 | Meaning                                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `from`, `to`                          | The first and the last day of the period in Tunis, both included                                      |
| `newClients`, `newProviders`          | Accounts (role `CLIENT`, `PROVIDER`) created in the period; a deleted account still counts            |
| `pendingProviders`                    | **Now**, not in the period: provider profiles `PENDING` (waiting for validation)                      |
| `bookings.total`, `bookings.byStatus` | Bookings **made** (`createdAt`) in the period, by their status today                                  |
| `bookings.completionRate`             | `COMPLETED` / `total`, in %, 1 decimal; `null` when `total` is 0                                      |
| `bookings.cancellationRate`           | `CANCELLED` / `total`, in %, 1 decimal; `null` when `total` is 0 (`DECLINED` is not a cancellation)   |
| `topTrades`                           | The 5 trades with the most bookings in the period (by the trade of the booked service), most first    |
| `topDelegations`                      | The 5 delegations (of the provider) with the most bookings in the period, most first                  |
| `reports.open`                        | **Now**: reports `OPEN` or `IN_REVIEW` (the same as `stats.reports.open`)                             |
| `reports.resolved`                    | Reports closed (`RESOLVED` or `REJECTED`) in the period                                               |
| `reports.avgResolutionDays`           | Average days from creation to closing of the reports closed in the period, 1 decimal (`null` if none) |

In the rankings, a trade or a delegation without a booking is not listed, and equal counts are sorted by
name. A booking whose service was deleted has no trade: it counts everywhere except in `topTrades`.

| Error                  | When                                     |
| ---------------------- | ---------------------------------------- |
| 400 `VALIDATION_ERROR` | `period` is not `7d`, `30d` or `12m`     |
| 401 `UNAUTHENTICATED`  | No token or an invalid token             |
| 403 `FORBIDDEN`        | The caller is a `CLIENT` or a `PROVIDER` |

### Providers

A provider profile has a `status`: `PENDING` (a new provider, waiting for an admin), `APPROVED` or
`SUSPENDED`. Only an `APPROVED` provider is listed by the public search.

**List:** `GET /api/admin/providers` (admin only), newest account first.

| Parameter | Type    | Default | Rule                                                                           |
| --------- | ------- | ------- | ------------------------------------------------------------------------------ |
| `status`  | string  | all     | `PENDING`, `APPROVED` or `SUSPENDED` (capitals); no value lists every provider |
| `page`    | integer | `1`     | 1 or more                                                                      |
| `limit`   | integer | `20`    | from 1 to 50                                                                   |

Success: `200` with `{ "items": [...], "page": 1, "limit": 20, "total": 21 }`. An empty page is not an
error. A bad parameter is a `400 VALIDATION_ERROR` with the problem under its name in `fields`.

```json
{
  "items": [
    {
      "id": "cmx8xpjt400007ger3clxqtdg",
      "name": "Sami Trabelsi",
      "email": "provider@proxiservice.tn",
      "phone": "+21698765432",
      "delegation": "Ben Arous",
      "bio": "Plombier et électricien avec 10 ans d’expérience.",
      "categories": [
        { "slug": "plumbing", "nameFr": "Plomberie", "nameAr": "سباكة", "nameEn": "Plumbing" }
      ],
      "servicesCount": 3,
      "ratingAvg": 4.5,
      "ratingCount": 12,
      "status": "PENDING",
      "registeredAt": "2026-12-04T09:30:00.000Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

`id` is the id of the provider **profile** (the one the `PATCH` below takes), and `registeredAt` is when
the account was created. The email and the phone are shown because the route is for admins only. `phone` is `null` for an account
that was deleted (R17). Nothing secret is in the answer.

**Approve or suspend:** `PATCH /api/admin/providers/{id}` (admin only), with the body
`{ "action": "approve" }` or `{ "action": "suspend" }`. Success: `200` with `{ "provider": { ... } }`, the
same object as an item of the list, with its new `status`.

| Action    | From                   | To          |
| --------- | ---------------------- | ----------- |
| `approve` | `PENDING`, `SUSPENDED` | `APPROVED`  |
| `suspend` | `PENDING`, `APPROVED`  | `SUSPENDED` |

Approving a `SUSPENDED` provider reinstates it, and suspending a `PENDING` one rejects it. The change is
made in one step, so two admins who click at the same moment can not both win.

**Every approve and suspend is logged.** In the same database transaction as the change of status, the
server writes one row of the admin log (`AdminAction`): `action` `PROVIDER_APPROVED` or
`PROVIDER_SUSPENDED`, `targetType` `PROVIDER`, `targetId` the provider profile id, `adminId` the admin
who called. The status and its log row succeed or fail together: if the row can not be written, the
status does not change and the answer is `500`. A `404` or a `409` changes nothing, so it writes no row.
The other admin routes (the reports of I18, the chat flags of M20) call the same helper
`logAdminAction` (`server/lib/admin/log.ts`) with the transaction client. The log is read with
`GET /api/admin/log` (see "Admin log" below).

| Error                    | When                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR`   | `action` is missing or is not `approve` or `suspend`; or the body is not a JSON object |
| 404 `NOT_FOUND`          | There is no provider profile with this id                                              |
| 409 `INVALID_TRANSITION` | The status does not allow the action (for example approving an `APPROVED` provider)    |
| 500 `INTERNAL_ERROR`     | The change or its log row failed: nothing was changed                                  |

What a status means for the provider:

- `PENDING`: can log in and complete the profile, but is not listed by the search.
- `APPROVED`: listed by the search and can receive bookings.
- `SUSPENDED`: **can not log in** (403 `ACCOUNT_SUSPENDED`, see "Log in"), the token they hold stops
  working at once (401 on every route), and they are not listed.

No notification is sent to the provider when the status changes. Imen's I11 can add
`PROVIDER_APPROVED` and `PROVIDER_SUSPENDED` notifications later.

### Admin log

`GET /api/admin/log` (admin only): what the admins did, **newest first** (the id breaks a tie on the
date, so a page never repeats or skips a row). It is **read only**.

| Parameter    | Type    | Default | Rule                                                                                                              |
| ------------ | ------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `page`       | integer | `1`     | 1 or more                                                                                                         |
| `limit`      | integer | `20`    | from 1 to 50                                                                                                      |
| `targetType` | string  | all     | `PROVIDER`, `REPORT`, `CHAT_MESSAGE` or `USER` (capitals); no value lists them all                                |
| `targetId`   | string  | all     | 1 to 64 characters: only the rows about this one target (a provider profile id, a report id or a chat message id) |

The page, the filters and the `total` are done by the database. Success: `200` with
`{ "items": [...], "page": 1, "limit": 20, "total": 2 }` and `Cache-Control: no-store`. An empty page is
not an error. A bad parameter (a page below 1, a `limit` over 50, an unknown `targetType`, an empty
`targetId`) is a `400 VALIDATION_ERROR` with the problem under its name in `fields`.

```json
{
  "items": [
    {
      "id": "cmxa1b2c30001abcd",
      "action": "PROVIDER_SUSPENDED",
      "targetType": "PROVIDER",
      "targetId": "cmx8xpjt400007ger3clxqtdg",
      "note": null,
      "createdAt": "2026-12-06T18:20:11.000Z",
      "admin": { "id": "cmx7admin0000abcd", "name": "Admin ProxiService" },
      "targetName": "Sami Trabelsi"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- `action`: `PROVIDER_APPROVED`, `PROVIDER_SUSPENDED`, `REPORT_STATUS_CHANGED`, `CHAT_FLAG_REVIEWED`, `USER_WARNED`, `USER_SUSPENDED`, `USER_SUSPENSION_LIFTED` (`targetType` `USER`, `targetId` the id of the **user**) or `REPORT_OPENED` (an admin opened the case file of a report: `targetType` `REPORT`).
- `targetId` is the id of the provider **profile**, the report or the chat message. It has no foreign
  key: the row stays readable when its target is deleted.
- `note` is the free text the admin left, or `null`.
- `admin` is only `{ id, name }`: the email, the phone and the password hash of the admin are never in
  the answer.
- `targetName` is the name of the provider for a `PROVIDER` target (read with one more query for the
  whole page, not one per row). It is `null` for the other targets and for a provider that does not
  exist any more.

**The log can not be changed through the API.** `GET` is the only method of the route: `POST`, `PUT`,
`PATCH` and `DELETE` answer `405 Method Not Allowed`. The rows are written only by the admin routes,
in the same transaction as the action they record.

| Error                  | When                                     |
| ---------------------- | ---------------------------------------- |
| 400 `VALIDATION_ERROR` | A parameter is not valid (see above)     |
| 401 `UNAUTHENTICATED`  | No token, or an invalid or expired token |
| 403 `FORBIDDEN`        | The caller is not an admin               |

## Provider profile

| Method | Path                    | Who can call it |
| ------ | ----------------------- | --------------- |
| `GET`  | `/api/provider/profile` | Provider        |
| `PUT`  | `/api/provider/profile` | Provider        |

The profile of the **logged-in** provider. There is no id in the path: the profile is found from the
token, so a provider can only ever read and change their own. (`/api/providers`, in the plural, is the
public search.) Every answer is `Cache-Control: no-store`.

### The provider profile object

```json
{
  "profile": {
    "id": "cm4pp0001",
    "name": "Sami Trabelsi",
    "email": "provider@proxiservice.tn",
    "phone": "+21698765432",
    "delegation": "Ben Arous",
    "bio": "Plombier depuis 10 ans.",
    "latitude": 36.7517,
    "longitude": 10.2245,
    "ratingAvg": 4.8,
    "ratingCount": 12,
    "status": "APPROVED",
    "categories": [
      {
        "id": "cm4cat001",
        "slug": "plumbing",
        "nameFr": "Plomberie",
        "nameAr": "سباكة",
        "nameEn": "Plumbing",
        "icon": "droplet"
      }
    ]
  }
}
```

- `id` is the id of the provider **profile** (the `providerId` of the other routes).
- `latitude` and `longitude` are `null` until the provider sets them.
- `status` is `PENDING`, `APPROVED` or `SUSPENDED`. Only an admin changes it (see Admin).
- `categories` are sorted by French name. The password hash is never in the answer.

### Get the profile

`GET /api/provider/profile`. No body. Success: `200` with the profile object above.

| Error                 | When                                                  |
| --------------------- | ----------------------------------------------------- |
| 401 `UNAUTHENTICATED` | No token, or an invalid or expired token              |
| 403 `FORBIDDEN`       | The caller is not a provider                          |
| 404 `NOT_FOUND`       | The provider has no profile (an account made by hand) |

### Update the profile

`PUT /api/provider/profile`. **PUT is a partial update**: only the fields that are sent change, the
others keep their value. At least one field must be sent. Success: `200` with the profile object
after the update.

| Field         | Type             | Rule                                                                                          |
| ------------- | ---------------- | --------------------------------------------------------------------------------------------- |
| `bio`         | string           | At most 500 characters (trimmed). An empty bio is allowed                                     |
| `phone`       | string           | A Tunisian number, like at register: 8 digits starting with 2 to 9, with or without `+216`    |
| `delegation`  | string           | One of the delegations of Greater Tunis (`server/prisma/data/delegations.ts`), exact spelling |
| `latitude`    | number           | From -90 to 90. Must be sent together with `longitude`                                        |
| `longitude`   | number           | From -180 to 180. Must be sent together with `latitude`                                       |
| `categoryIds` | array of strings | At least one id, no duplicates, every id an existing category. **Replaces** the whole list    |

- The phone is saved as `+216` and the 8 digits, on the account and on the profile (they never
  disagree).
- A provider can **never** change `status`, `ratingAvg`, `ratingCount` or `userId` here: they are not
  part of the route, so they are ignored if they are sent.

| Error                  | When                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | A field breaks a rule, no field is sent (`fields.body`), the body is not a JSON object, or a category does not exist (`fields.categoryIds`) |
| 401 `UNAUTHENTICATED`  | No token, or an invalid or expired token                                                                                                    |
| 403 `FORBIDDEN`        | The caller is not a provider                                                                                                                |
| 404 `NOT_FOUND`        | The provider has no profile (an account made by hand)                                                                                       |

## Provider pause

| Method   | Path                  | Who can call it        |
| -------- | --------------------- | ---------------------- |
| `GET`    | `/api/provider/pause` | The logged-in provider |
| `PUT`    | `/api/provider/pause` | The logged-in provider |
| `DELETE` | `/api/provider/pause` | The logged-in provider |

"Disponible / En pause" of the logged-in provider. The profile is always the caller's own, found from
the token, never from an id. The three routes answer `200` with the pause as it is after the call:

```json
{ "pause": { "paused": true, "until": "2026-12-25T00:00:00.000Z" } }
```

- `GET` reads the pause. `PUT` starts a pause (it replaces the one that was running). `DELETE` ends it:
  the provider is available again (safe to call when not paused).
- Body of `PUT`: `{ "until": "2026-12-25T00:00:00.000Z" }`, the end of the pause (ISO 8601, in the
  future, at most 365 days away). `until` left out or `null` = "until I come back": the pause lasts
  until the provider calls `DELETE`, and `until` is `null` in the answer.
- A pause ends by itself when its end date has passed: nothing runs at that time, every read
  compares the date with the current time.
- While paused, the provider is **not in the search** (`GET /api/providers`) nor in the provider count
  of the categories, and `POST /api/bookings` answers `409 PROVIDER_PAUSED`. The public page still
  opens, with `paused: true`. The bookings already sent or accepted are not touched: the provider can
  still accept, decline, start and complete them, and the client can still cancel.
- The favourites of a client (`GET /api/favourites`) still list a paused provider, as usual: the list
  items have no `paused` field. The client sees the pause on the provider's page, and a booking
  request gets `409 PROVIDER_PAUSED`.
- The app's presets ("Jusqu'à demain", 3 days, 1 week) send the end of the last day (midnight on the
  phone), so "Jusqu'à demain" lasts the whole of tomorrow.
- Stored in one column, `provider_profiles.pausedUntil`: `NULL` = available, a date = paused until
  then, `9999-12-31 23:59:59` = "until I come back".

| Error                  | When                                                                            |
| ---------------------- | ------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `until` is not an ISO date, is not in the future, or is more than 365 days away |
| 401 `UNAUTHENTICATED`  | No token, or an invalid or expired token                                        |
| 403 `FORBIDDEN`        | The caller is not a provider (a client or an admin can not pause anyone)        |
| 404 `NOT_FOUND`        | The provider has no profile (an account made by hand)                           |

## Provider services

| Method   | Path                          | Who can call it      |
| -------- | ----------------------------- | -------------------- |
| `GET`    | `/api/provider/services`      | Provider             |
| `POST`   | `/api/provider/services`      | Provider             |
| `PUT`    | `/api/provider/services/{id}` | Provider (the owner) |
| `DELETE` | `/api/provider/services/{id}` | Provider (the owner) |

The services of the **logged-in** provider (what they offer, with a price range). The owner is found
from the token: a provider id is never sent, and one that is sent in the body is ignored. Every answer
is `Cache-Control: no-store`.

### The service object

```json
{
  "service": {
    "id": "cm4sv0001",
    "categoryId": "cm4cat001",
    "title": "Réparation de fuite",
    "description": "Fuite sous évier.",
    "priceMin": 40,
    "priceMax": 80,
    "durationMin": 60
  }
}
```

- `priceMin`, `priceMax` (in DT) and `durationMin` (in minutes) are `null` when the provider gave none.
- `description` is `""` when there is none.

### List the services

`GET /api/provider/services`. No body. Success: `200` with `{ "services": [ ...service objects ] }`,
sorted by title. An empty list is `{ "services": [] }`.

### Create a service

`POST /api/provider/services`. Success: `201` with `{ "service": { ... } }`, the service that was
created.

| Field         | Type    | Rule                                                              |
| ------------- | ------- | ----------------------------------------------------------------- |
| `categoryId`  | string  | Required. The id of an existing category                          |
| `title`       | string  | Required. 3 to 80 characters (trimmed)                            |
| `description` | string  | Optional, at most 500 characters (trimmed). Default `""`          |
| `priceMin`    | number  | Optional. Greater than 0, at most 9999999.999, at most 3 decimals |
| `priceMax`    | number  | Optional. Same rules as `priceMin`, and at least `priceMin`       |
| `durationMin` | integer | Optional. A whole number of minutes, greater than 0               |

| Error                  | When                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | A field breaks a rule, the body is not a JSON object, or the category does not exist (`fields.categoryId`) |
| 401 `UNAUTHENTICATED`  | No token, or an invalid or expired token                                                                   |
| 403 `FORBIDDEN`        | The caller is not a provider                                                                               |
| 404 `NOT_FOUND`        | The provider has no profile (an account made by hand)                                                      |

### Update a service

`PUT /api/provider/services/{id}`. The body is **the same as for the creation** (see the table above):
the service is **replaced**, so `description`, `priceMin`, `priceMax` and `durationMin` that are not
sent become empty (`""` and `null`). The owner never changes. Success: `200` with `{ "service": { ... } }`
after the update.

### Delete a service

`DELETE /api/provider/services/{id}`. No body. Success: `200` with `{ "service": { ... } }`, the service
that was deleted. A booking that used the service is **kept**: it is not blocked and not deleted, it
only loses its link to the service (`service` is `null` in the booking answers).

### The service of another provider

For `PUT` and `DELETE`, a service that belongs to another provider answers **`404 NOT_FOUND`**, exactly
like an id that does not exist: a provider can not find out which ids exist.

| Error                  | When (`PUT` and `DELETE`)                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| 400 `VALIDATION_ERROR` | `PUT` only: a field breaks a rule, the body is not a JSON object, or the category does not exist |
| 401 `UNAUTHENTICATED`  | No token, or an invalid or expired token                                                         |
| 403 `FORBIDDEN`        | The caller is not a provider                                                                     |
| 404 `NOT_FOUND`        | The service does not exist or is not the caller's, or the provider has no profile                |

## Provider availability

| Method | Path                         | Who can call it |
| ------ | ---------------------------- | --------------- |
| `GET`  | `/api/provider/availability` | Provider        |
| `PUT`  | `/api/provider/availability` | Provider        |

The weekly opening hours of the **logged-in** provider. The owner is found from the token. Every
answer is `Cache-Control: no-store`. One interval is a weekday and two times in **minutes since
midnight** (9:00 is `540`, 17:30 is `1050`, the end of the day is `1440`):

```json
{
  "availability": [
    { "weekday": 1, "startMinute": 540, "endMinute": 1020 },
    { "weekday": 2, "startMinute": 540, "endMinute": 1020 }
  ]
}
```

`GET` answers `200` with `{ "availability": [ ... ] }`, sorted by `weekday`. A provider that never set
their week gets `{ "availability": [] }`.

`PUT` **replaces the whole week** in one transaction (the old intervals are deleted and the new ones
created, or nothing changes) and answers `200` with the new `{ "availability": [ ... ] }`. An empty
list clears the week. The body is `{ "availability": [ ...intervals ] }`:

| Field         | Type    | Rule                                                                                                    |
| ------------- | ------- | ------------------------------------------------------------------------------------------------------- |
| `weekday`     | integer | Required, 0 to 6. Each weekday can appear only once                                                     |
| `startMinute` | integer | Required, 0 to 1439                                                                                     |
| `endMinute`   | integer | Required, 1 to 1440, and greater than `startMinute`                                                     |
| (the list)    | array   | Required, at most 7 intervals. A field of the list is named like `availability.2.endMinute` in `fields` |

| Error                  | When                                                                |
| ---------------------- | ------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `PUT` only: a field breaks a rule, or the body is not a JSON object |
| 401 `UNAUTHENTICATED`  | No token, or an invalid or expired token                            |
| 403 `FORBIDDEN`        | The caller is not a provider                                        |
| 404 `NOT_FOUND`        | The provider has no profile (an account made by hand)               |

- One interval per weekday means **no lunch break** for now: a day is one block, from `startMinute` to
  `endMinute`.
- `POST /api/bookings` does **not** check the weekly hours or the time off yet: a follow-up. When it
  does, **urgent** requests must skip the weekly hours check (they have their own 07:00 to 20:00 limit).

## Provider time off

| Method   | Path                          | Who can call it      |
| -------- | ----------------------------- | -------------------- |
| `GET`    | `/api/provider/time-off`      | Provider             |
| `POST`   | `/api/provider/time-off`      | Provider             |
| `DELETE` | `/api/provider/time-off/{id}` | Provider (the owner) |

The periods when the **logged-in** provider is not available (holiday, sickness...). Every answer is
`Cache-Control: no-store`.

```json
{
  "timeOff": {
    "id": "cm4to0001",
    "from": "2026-12-24T08:00:00.000Z",
    "to": "2026-12-27T20:00:00.000Z",
    "reason": "Vacances"
  }
}
```

`from` and `to` are ISO 8601 dates in UTC. `reason` is `null` when there is none.

- `GET /api/provider/time-off`: `200` with `{ "timeOffs": [ ... ] }`, the first to start first. An empty
  list is `{ "timeOffs": [] }`.
- `POST /api/provider/time-off`: `201` with `{ "timeOff": { ... } }`, the one that was created.

  | Field    | Type   | Rule                                                                            |
  | -------- | ------ | ------------------------------------------------------------------------------- |
  | `from`   | string | Required. An ISO 8601 date and time with `Z` or an offset                       |
  | `to`     | string | Required. Same format, and after `from`                                         |
  | `reason` | string | Optional, at most 200 characters (trimmed). An empty reason is stored as `null` |

- `DELETE /api/provider/time-off/{id}`: no body. `200` with `{ "timeOff": { ... } }`, the one that was
  deleted. A time off that belongs to another provider answers **`404 NOT_FOUND`**, exactly like an id
  that does not exist.

| Error                  | When                                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `POST` only: a field breaks a rule, or the body is not a JSON object                                  |
| 401 `UNAUTHENTICATED`  | No token, or an invalid or expired token                                                              |
| 403 `FORBIDDEN`        | The caller is not a provider                                                                          |
| 404 `NOT_FOUND`        | `DELETE`: the time off does not exist or is not the caller's. All routes: the provider has no profile |

Nothing checks the bookings against the availability or the time off yet.

## Provider agenda

| Method | Path                   | Who can call it |
| ------ | ---------------------- | --------------- |
| `GET`  | `/api/provider/agenda` | Provider        |

The bookings of the **logged-in** provider for one calendar month, grouped by day, to draw a month
view and the list of a day. It only reads. `Cache-Control: no-store`. The query is `?month=YYYY-MM`,
required, a month between `2000-01` and `2100-12`. The month is the calendar month **in Tunis**
(`Africa/Tunis`, through `Intl`: no fixed offset): from midnight on the 1st to midnight on the 1st of
the next month. Success: `200`.

```json
{
  "month": "2026-12",
  "timeZone": "Africa/Tunis",
  "days": [
    {
      "date": "2026-12-21",
      "count": 2,
      "bookings": [
        {
          "id": "cm4bk0001",
          "scheduledAt": "2026-12-21T08:00:00.000Z",
          "status": "PENDING",
          "clientName": "Leila Karoui",
          "clientPhone": null,
          "serviceTitle": "Réparation de fuite"
        },
        {
          "id": "cm4bk0002",
          "scheduledAt": "2026-12-21T13:00:00.000Z",
          "status": "ACCEPTED",
          "clientName": "Karim Ben Salah",
          "clientPhone": "+21698123456",
          "serviceTitle": null
        }
      ]
    }
  ]
}
```

- `days` has only the days that have at least one booking, sorted by `date` (`YYYY-MM-DD`, the day in
  Tunis). A month without booking is `"days": []`.
- `bookings` are sorted by `scheduledAt`, then by `id`. `count` is the number of bookings of the day.
- `clientPhone` is the phone of the client **only** when the booking is `ACCEPTED`, `IN_PROGRESS` or
  `COMPLETED` (the provider has accepted it, same rule as the booking object). For `PENDING`, `DECLINED`
  and `CANCELLED` it is `null`: the server never sends it.
- Every status is included (the six values of `BookingStatus`): nothing is hidden, the app shows the
  status.
- `scheduledAt` is an ISO 8601 string in UTC (9:00 in Tunis is `08:00:00.000Z`). A booking at
  23:30 UTC on the 20th is on the **21st** in Tunis.
- `serviceTitle` is `null` when the booking has no service (a service that was deleted).
- Only the bookings sent to the caller's profile. A booking of another provider never appears. The
  answer holds only the name of the client: no email, phone or address.

| Error                  | When                                                                 |
| ---------------------- | -------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `month` is missing or is not a month like `2026-12` (`fields.month`) |
| 401 `UNAUTHENTICATED`  | No token, or an invalid or expired token                             |
| 403 `FORBIDDEN`        | The caller is not a provider                                         |

## Bookings

| Method  | Path                        | Who can call it           |
| ------- | --------------------------- | ------------------------- |
| `POST`  | `/api/bookings`             | Client                    |
| `GET`   | `/api/bookings`             | Client or provider        |
| `GET`   | `/api/bookings/{id}`        | The booking's two parties |
| `PATCH` | `/api/bookings/{id}/status` | The booking's two parties |

### The booking object

Every booking route returns this object.

```json
{
  "id": "cm4bk0001",
  "status": "PENDING",
  "scheduledAt": "2026-12-08T09:30:00.000Z",
  "address": "Rue de la République, Ben Arous",
  "description": "Fuite chauffe-eau. Vanne déjà fermée.",
  "createdAt": "2026-12-01T08:43:00.000Z",
  "updatedAt": "2026-12-01T08:43:00.000Z",
  "acceptedAt": null,
  "startedAt": null,
  "completedAt": null,
  "client": {
    "id": "cm4us0001",
    "name": "Leila Karoui",
    "phone": null
  },
  "provider": {
    "id": "cm4pp0001",
    "name": "Sami Trabelsi",
    "phone": "+21620000002",
    "ratingAvg": 4.9,
    "ratingCount": 32
  },
  "categorySlug": "plumbing",
  "service": {
    "id": "cm4sv0001",
    "title": "Réparation chauffe-eau",
    "priceMin": "40.000",
    "priceMax": "90.000"
  },
  "review": null
}
```

- `service` is `null` when the booking has no service. Prices are in Tunisian dinars, sent as strings
  so that no precision is lost, and can be `null`.
- `review` is `null` or a [review object](#the-review-object).
- `categorySlug` is the trade of the booking: the one of the service, else the provider's first one.
- `status` is `EXPIRED` when the provider did not answer in time ([bookings.md](bookings.md)).
- Phone numbers are visible only to the two parties of the booking. The `client.phone` is `null` when the client deleted their account (R17).

- Phone numbers are visible only to the two parties of the booking. The client's phone number is
  sent only after acceptance: `client.phone` is `null` while the booking is `PENDING`, and for a
  `DECLINED` or `CANCELLED` booking. It is sent for `ACCEPTED`, `IN_PROGRESS` and `COMPLETED`.

### Create a booking

`POST /api/bookings` (client)

| Field         | Type   | Required | Rule                               |
| ------------- | ------ | -------- | ---------------------------------- |
| `providerId`  | string | yes      | An existing provider profile       |
| `serviceId`   | string | no       | A service of that provider         |
| `scheduledAt` | string | yes      | ISO 8601 date, a bookable slot     |
| `address`     | string | yes      | 5 to 191 characters                |
| `description` | string | yes      | The problem, 10 to 1000 characters |

```json
{
  "providerId": "cm4pp0001",
  "serviceId": "cm4sv0001",
  "scheduledAt": "2026-12-08T09:30:00.000Z",
  "address": "Rue de la République, Ben Arous",
  "description": "Fuite chauffe-eau. Vanne déjà fermée."
}
```

Success: `201` with `{ "booking": <booking object> }`. The status is `PENDING`.

Bookable slots, in Tunisia time (`Africa/Tunis`, UTC+1): from today to 28 days ahead (the last day
included), from 07:00 to 20:00 (both included), every 30 minutes with no seconds, and at least 2
hours from now.

A time slot is taken when the same provider already has a `PENDING`, `ACCEPTED` or `IN_PROGRESS`
booking with the same `scheduledAt`. The check and the creation must happen together, so that two
clients cannot take one slot at the same moment.

| Error                  | When                                                                 |
| ---------------------- | -------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | Invalid field, or `serviceId` is not one of this provider's services |
| 401 `UNAUTHENTICATED`  | Not logged in                                                        |
| 403 `FORBIDDEN`        | The user is not a client                                             |
| 404 `NOT_FOUND`        | The provider does not exist or is not `APPROVED`                     |
| 400 `INVALID_SLOT`     | Not a slot: outside 07:00 to 20:00, off the half hour, or too soon   |
| 400 `OUT_OF_RANGE`     | The day is in the past or more than 28 days ahead                    |
| 409 `SLOT_TAKEN`       | The slot is taken                                                    |
| 409 `PROVIDER_PAUSED`  | The provider is "En pause" ([Provider pause](#provider-pause))       |

### List my bookings

`GET /api/bookings?status=PENDING&page=1&limit=20` (client or provider)

Returns only the caller's own bookings, latest `scheduledAt` first.

| Parameter | Type   | Required | Rule                          |
| --------- | ------ | -------- | ----------------------------- |
| `status`  | string | no       | One of the seven statuses     |
| `page`    | number | no       | See [Pagination](#pagination) |
| `limit`   | number | no       | See [Pagination](#pagination) |

No request body. Success: `200`.

```json
{
  "items": [
    {
      "id": "cm4bk0001",
      "status": "PENDING",
      "scheduledAt": "2026-12-08T09:30:00.000Z",
      "address": "Rue de la République, Ben Arous",
      "description": "Fuite chauffe-eau. Vanne déjà fermée.",
      "createdAt": "2026-12-01T08:43:00.000Z",
      "updatedAt": "2026-12-01T08:43:00.000Z",
      "acceptedAt": null,
      "startedAt": null,
      "completedAt": null,
      "client": { "id": "cm4us0001", "name": "Leila Karoui", "phone": null },
      "provider": {
        "id": "cm4pp0001",
        "name": "Sami Trabelsi",
        "phone": "+21620000002",
        "ratingAvg": 4.9,
        "ratingCount": 32
      },
      "service": null,
      "review": null
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

| Error                  | When                                                         |
| ---------------------- | ------------------------------------------------------------ |
| 400 `VALIDATION_ERROR` | Invalid query parameter                                      |
| 401 `UNAUTHENTICATED`  | Not logged in                                                |
| 403 `FORBIDDEN`        | The user is not a client or a provider (an `ADMIN` gets 403) |

### Get one booking

`GET /api/bookings/{id}` (the booking's client or provider)

No request body. Success: `200` with `{ "booking": <booking object> }`.

| Error                 | When                                                         |
| --------------------- | ------------------------------------------------------------ |
| 401 `UNAUTHENTICATED` | Not logged in                                                |
| 403 `FORBIDDEN`       | The user is not a client or a provider (an `ADMIN` gets 403) |
| 404 `NOT_FOUND`       | The booking does not exist or is not the caller's            |

### Change the status

`PATCH /api/bookings/{id}/status` (the booking's client or provider)

| Field    | Type   | Required | Rule                                                              |
| -------- | ------ | -------- | ----------------------------------------------------------------- |
| `status` | string | yes      | `ACCEPTED`, `DECLINED`, `IN_PROGRESS`, `COMPLETED` or `CANCELLED` |

```json
{ "status": "ACCEPTED" }
```

| Requested status | Allowed role | Allowed current status | Date that is set |
| ---------------- | ------------ | ---------------------- | ---------------- |
| `ACCEPTED`       | Provider     | `PENDING`              | `acceptedAt`     |
| `DECLINED`       | Provider     | `PENDING`              | none             |
| `IN_PROGRESS`    | Provider     | `ACCEPTED`             | `startedAt`      |
| `COMPLETED`      | Provider     | `IN_PROGRESS`          | `completedAt`    |
| `CANCELLED`      | Client       | `PENDING`, `ACCEPTED`  | none             |

Success: `200` with `{ "booking": <booking object> }`.

| Error                    | When                                                                       |
| ------------------------ | -------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR`   | `status` is missing or not in the list (`PENDING` is refused)              |
| 401 `UNAUTHENTICATED`    | Not logged in                                                              |
| 403 `FORBIDDEN`          | The role cannot request this status, for example a client sends `ACCEPTED` |
| 404 `NOT_FOUND`          | The booking does not exist or is not the caller's                          |
| 409 `INVALID_TRANSITION` | The current status does not allow this change                              |
| 409 `BOOKING_TOO_EARLY`  | `IN_PROGRESS` before the day of the booking                                |
| 409 `REQUEST_EXPIRED`    | `ACCEPTED` or `DECLINED` on a request that expired                         |

The 409 error of this route also says the status of the booking now (`from`) and the status that was
asked for (`to`), so the app can tell the user why:

```json
{
  "error": {
    "code": "INVALID_TRANSITION",
    "message": "The booking cannot change to this status from its current status.",
    "from": "COMPLETED",
    "to": "CANCELLED"
  }
}
```

A job can be started from 00:00 (Tunisia time, UTC+1) of the day of `scheduledAt`. Before that
day the answer is `409` with the code `BOOKING_TOO_EARLY` and the booking does not change.

A person who is not the client or the provider of the booking always gets `404`, never `409`, so the
answer does not reveal that the booking exists.

## Booking messages

The chat between the client and the provider of a booking. Only those two can use it; anybody else
gets `404`, as for a booking that does not exist.

| Method | Path                               | Who can call it           |
| ------ | ---------------------------------- | ------------------------- |
| `GET`  | `/api/bookings/{id}/messages`      | The booking's two parties |
| `POST` | `/api/bookings/{id}/messages`      | The booking's two parties |
| `POST` | `/api/bookings/{id}/messages/read` | The booking's two parties |
| `GET`  | `/api/messages/unread`             | A client or a provider    |

A message can be **sent** only while the booking is `ACCEPTED` or `IN_PROGRESS`. It can be **read**
in any status, so the history stays after the booking is cancelled or completed.

### The message object

```json
{
  "id": "cm4ms0001",
  "senderId": "cm4us0001",
  "text": "J'arrive à 9 h.",
  "createdAt": "2026-12-01T08:51:00.000Z",
  "readAt": null
}
```

`senderId` is the id of the user account of the sender.

### List the messages of a booking

`GET /api/bookings/{id}/messages?after=<message id>`

Success: `200` with `{ "items": [...], "canSend": true }`, **oldest first**. Without `after` the answer
holds the latest 200 messages. With `after` (the id of the last message the app has) it holds only the
newer ones. `canSend` says if a message can be sent now.

| Error                  | When                                              |
| ---------------------- | ------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `after` is not a message of this booking          |
| 401 `UNAUTHENTICATED`  | Not logged in                                     |
| 403 `FORBIDDEN`        | An admin                                          |
| 404 `NOT_FOUND`        | The booking does not exist or is not the caller's |

### Send a message

`POST /api/bookings/{id}/messages` with `{ "text": "..." }`: 1 to 2000 characters after trimming.

Success: `201` with `{ "message": { ... } }`. The sender is the logged-in user.

| Error                  | When                                              |
| ---------------------- | ------------------------------------------------- |
| 400 `VALIDATION_ERROR` | Invalid body                                      |
| 401 `UNAUTHENTICATED`  | Not logged in                                     |
| 403 `FORBIDDEN`        | An admin                                          |
| 404 `NOT_FOUND`        | The booking does not exist or is not the caller's |
| 409 `CHAT_CLOSED`      | The booking is not `ACCEPTED` or `IN_PROGRESS`    |

## Reviews

| Method | Path                          | Who can call it      |
| ------ | ----------------------------- | -------------------- |
| `POST` | `/api/bookings/{id}/review`   | The booking's client |
| `GET`  | `/api/providers/{id}/reviews` | Anyone (no login)    |
| `GET`  | `/api/reviews/{id}`           | Anyone (no login)    |

A booking has at most one review. A review cannot be changed or deleted.

### The review object

```json
{
  "id": "cm4rv0001",
  "bookingId": "cm4bk0001",
  "rating": 5,
  "comment": "Travail rapide et propre.",
  "authorName": "Leila K.",
  "photos": [{ "id": "cm4ph0001" }],
  "createdAt": "2026-12-08T12:00:00.000Z"
}
```

`authorName` is the client's first name and the first letter of their last name. `photos` keeps the
order in which they were sent. It holds only the photo IDs: the image data is returned only by
[Get one review](#get-one-review), and the server never reads it from the database for any other
route.

### Review a booking

`POST /api/bookings/{id}/review` (the booking's client)

| Field     | Type     | Required | Rule                                                                    |
| --------- | -------- | -------- | ----------------------------------------------------------------------- |
| `rating`  | integer  | yes      | From 1 to 5                                                             |
| `comment` | string   | yes      | 1 to 1000 characters                                                    |
| `photos`  | string[] | no       | At most 3. Each is a JPEG or PNG data URI of at most 500,000 characters |

```json
{
  "rating": 5,
  "comment": "Travail rapide et propre.",
  "photos": ["data:image/jpeg;base64,/9j/4AAQSkZJRg=="]
}
```

Before sending a photo, the app must resize it to about 800 px on its longest side and compress it
with a low quality setting. This keeps the whole request under Vercel's limit of about 4.5 MB.

Success: `201` with `{ "review": <review object> }`. The server updates the provider's `ratingAvg`
and `ratingCount` at the same time.

| Error                       | When                                              |
| --------------------------- | ------------------------------------------------- |
| 400 `VALIDATION_ERROR`      | Invalid rating, comment or photo                  |
| 401 `UNAUTHENTICATED`       | Not logged in                                     |
| 403 `FORBIDDEN`             | The user is not a client                          |
| 404 `NOT_FOUND`             | The booking does not exist or is not the caller's |
| 409 `BOOKING_NOT_COMPLETED` | The booking is not `COMPLETED`                    |
| 409 `REVIEW_ALREADY_EXISTS` | The booking already has a review                  |

### List a provider's reviews

`GET /api/providers/{id}/reviews?page=1&limit=20&sort=recent` (no login)

`{id}` is the provider profile ID. `sort` is `recent` (newest first, the default), `best` (highest
rating first) or `worst` (lowest rating first); equal ratings stay newest first. `page` and `limit`
follow [Pagination](#pagination). Photos are listed by ID only, without their data. No request body.
Success: `200`.

```json
{
  "items": [
    {
      "id": "cm4rv0001",
      "bookingId": "cm4bk0001",
      "rating": 5,
      "comment": "Travail rapide et propre.",
      "authorName": "Leila K.",
      "photos": [{ "id": "cm4ph0001" }],
      "createdAt": "2026-12-08T12:00:00.000Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "ratingAvg": 5,
  "ratingCount": 1
}
```

| Error                  | When                        |
| ---------------------- | --------------------------- |
| 400 `VALIDATION_ERROR` | Invalid query parameter     |
| 404 `NOT_FOUND`        | The provider does not exist |

### Get one review

`GET /api/reviews/{id}` (no login)

The only route that returns the image data. No request body. Success: `200`. The `data` value below is
shortened.

```json
{
  "review": {
    "id": "cm4rv0001",
    "bookingId": "cm4bk0001",
    "rating": 5,
    "comment": "Travail rapide et propre.",
    "authorName": "Leila K.",
    "photos": [{ "id": "cm4ph0001", "data": "data:image/jpeg;base64,/9j/4AAQSkZJRg==" }],
    "createdAt": "2026-12-08T12:00:00.000Z"
  }
}
```

| Error           | When                      |
| --------------- | ------------------------- |
| 404 `NOT_FOUND` | The review does not exist |

The chats are private: an admin has no access to them (403 on every chat route), also when the booking
has a report. The notification of a message only says who wrote, never the text.

### Mark the messages as read

`POST /api/bookings/{id}/messages/read`, when the chat is opened. No request body. It sets `readAt` on
the unread messages **of the other party**, and marks the caller's `MESSAGE_RECEIVED` notifications of
this booking as read. It works in any status. Success: `200` with `{ "updated": 2 }`, the number of
messages that were unread.

| Error                 | When                                              |
| --------------------- | ------------------------------------------------- |
| 401 `UNAUTHENTICATED` | Not logged in                                     |
| 403 `FORBIDDEN`       | An admin                                          |
| 404 `NOT_FOUND`       | The booking does not exist or is not the caller's |

### Unread messages per booking

`GET /api/messages/unread`. Success: `200` with `{ "items": [{ "bookingId": "cm4bk0001", "count": 2 }] }`:
the messages of the other party that are unread, for the caller's own bookings. A booking with none is
not listed.

| Error                 | When          |
| --------------------- | ------------- |
| 401 `UNAUTHENTICATED` | Not logged in |
| 403 `FORBIDDEN`       | An admin      |

## Notifications

| Method  | Path                           | Who can call it    |
| ------- | ------------------------------ | ------------------ |
| `GET`   | `/api/notifications`           | Any logged in user |
| `PATCH` | `/api/notifications/{id}/read` | Its recipient      |
| `POST`  | `/api/notifications/read-all`  | Any logged in user |

Only the server creates notifications. The app reads them from these routes and can show them as
local notifications.

| `type`                  | Sent to         | When                            |
| ----------------------- | --------------- | ------------------------------- |
| `BOOKING_REQUESTED`     | Provider        | A client creates a booking      |
| `BOOKING_ACCEPTED`      | Client          | The provider accepts            |
| `BOOKING_DECLINED`      | Client          | The provider declines           |
| `BOOKING_STARTED`       | Client          | The provider starts the work    |
| `BOOKING_COMPLETED`     | Client          | The provider completes the work |
| `BOOKING_CANCELLED`     | Provider        | The client cancels              |
| `BOOKING_EXPIRED`       | Client          | Nobody answered in time         |
| `REVIEW_RECEIVED`       | Provider        | The client posts a review       |
| `MESSAGE_RECEIVED`      | The other party | A chat message is sent          |
| `REPORT_STATUS_CHANGED` | Reporter        | An admin moves their report     |
| `REPORT_RECEIVED`       | Reported person | A report is made about them     |
| `REPORT_DECIDED`        | Both people     | An admin decides the report     |

The app builds the translated text from `type`. `title` and `body` are a French fallback. `data` is
`{ bookingId }`; for a report it is `{ reportId, bookingId }`, and `title` and `body` depend on the new
status (the admin's note is never in them).

A user can turn off `BOOKING_STARTED` and `BOOKING_COMPLETED` (see Notification settings). Then they
are not created at all.

### Notification settings

`GET /api/me/notification-settings` and `PATCH /api/me/notification-settings` (any logged in user,
for their own settings only).

```json
{ "settings": { "messages": true, "bookingUpdates": true, "reminders": true, "tips": false } }
```

`PATCH` takes one or more of the four switches as `true` or `false`, for example
`{ "bookingUpdates": false }`, and answers all four.

| Switch           | What it turns off                                                        |
| ---------------- | ------------------------------------------------------------------------ |
| `messages`       | New message in a booking chat (the message is always saved and shown)    |
| `bookingUpdates` | `BOOKING_STARTED` and `BOOKING_COMPLETED` only                           |
| `reminders`      | Reminders before a job (nothing sends them yet)                          |
| `tips`           | Tips and news, off until the user turns them on (nothing sends them yet) |

Warnings, suspensions, report updates, new requests, accepted, declined, cancelled and reviews are
always sent.

| Error                  | When                                                          |
| ---------------------- | ------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | No switch, an unknown name, or a value that is not true/false |
| 401 `UNAUTHENTICATED`  | Not logged in                                                 |

`REPORT_RECEIVED` is for the person a report is about: `data` is `{ reportId, bookingId, deadline, key,
params }` (`deadline`: 48 hours after the report was made, `params` `{ hours: 48 }`); they can answer with
`POST /api/reports/{id}/response`. The text of what the reporter wrote is never in it. `REPORT_DECIDED` is
for the author and the person the report is about; `data` is `{ reportId, bookingId, outcome, key, params
}` with `key` `notifications.REPORT_DECIDED_<outcome>` and `params` `{ reason }`; the reason of the admin
is in the body (both people read it). `key` and `params` are the key of the dictionaries of the app and its
values; `title` and `body` are the French fallback.

### List my notifications

`GET /api/notifications?page=1&limit=20` (any logged in user)

Returns only the caller's notifications, newest first. `page` and `limit` follow
[Pagination](#pagination). No request body. Success: `200`. `unreadCount` counts all unread
notifications, not only those of this page.

```json
{
  "items": [
    {
      "id": "cm4nt0001",
      "type": "BOOKING_ACCEPTED",
      "title": "Réservation acceptée",
      "body": "Sami Trabelsi a accepté votre demande.",
      "data": { "bookingId": "cm4bk0001" },
      "readAt": null,
      "createdAt": "2026-12-01T08:51:00.000Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "unreadCount": 1
}
```

| Error                  | When                    |
| ---------------------- | ----------------------- |
| 400 `VALIDATION_ERROR` | Invalid query parameter |
| 401 `UNAUTHENTICATED`  | Not logged in           |

### Mark one as read

`PATCH /api/notifications/{id}/read` (its recipient)

No request body. Success: `200`. Calling it again changes nothing and keeps the first `readAt`.

```json
{
  "notification": {
    "id": "cm4nt0001",
    "type": "BOOKING_ACCEPTED",
    "title": "Réservation acceptée",
    "body": "Sami Trabelsi a accepté votre demande.",
    "data": { "bookingId": "cm4bk0001" },
    "readAt": "2026-12-01T09:00:00.000Z",
    "createdAt": "2026-12-01T08:51:00.000Z"
  }
}
```

| Error                 | When                                                   |
| --------------------- | ------------------------------------------------------ |
| 401 `UNAUTHENTICATED` | Not logged in                                          |
| 404 `NOT_FOUND`       | The notification does not exist or is not the caller's |

### Mark all as read

`POST /api/notifications/read-all` (any logged in user)

No request body. Success: `200`. `updated` is the number of notifications that were unread.

```json
{ "updated": 3 }
```

| Error                 | When          |
| --------------------- | ------------- |
| 401 `UNAUTHENTICATED` | Not logged in |

## Chat

The chatbot of the app: the user describes a problem, the model finds the trade and the urgency. How it
works (prompt, languages, privacy) is in [chatbot.md](chatbot.md). Built in M9, step by step: today the
route answers from Gemini, or from Groq when Gemini fails, or from a keyword fallback when both fail,
and saves the conversation, with a limit of 20 messages per 10 minutes for each user.

### Send a message

`POST /api/chat` (any logged in user)

| Field            | Type   | Required | Rule                                                                                                     |
| ---------------- | ------ | -------- | -------------------------------------------------------------------------------------------------------- |
| `message`        | string | yes      | 1 to 1000 characters, after the spaces around it are removed                                             |
| `conversationId` | string | no       | The `id` of one of the caller's conversations, 1 to 64 characters. Without it, a new conversation starts |
| `lat`            | number | no       | Latitude of the user, from -90 to 90. Sent together with `lng`, or not at all                            |
| `lng`            | number | no       | Longitude of the user, from -180 to 180. Sent together with `lat`, or not at all                         |

```json
{ "message": "3andi fuite fel robinet", "lat": 36.8065, "lng": 10.1815 }
```

`lat` and `lng` are optional: without them the app can still talk to the bot, but the providers it
suggests can not be sorted by distance (`distanceKm` is then `null`). A message with only one of the two is refused, with
the problem under the missing field (`fields.lng` or `fields.lat`), like the search of providers.

A message without `conversationId` starts a new conversation. The answer gives its `id`: the app keeps
it and sends it with every next message of the same chat, and the model then reads the last 10
messages of the conversation (the 10 most recent ones, oldest first) before the new message. A
conversation belongs to the user who started it: nobody else can continue it, not even an admin.

Success: `200` with the id of the conversation and the answer of the model, checked by the server (the
model is never trusted):

```json
{
  "conversationId": "cmxa7cnlr0000moercod3ldxi",
  "messageId": "cmxa7cnlr0001moercod3ldxi",
  "reply": "Fhemtek, 3andek mochkla fel robinet. Hethom el plombiers elli 9rab lik, akhtar we7ed w reservi.",
  "category": "plumbing",
  "urgency": "normal",
  "action": "suggest_providers",
  "language": "derja",
  "quickReplies": [],
  "summary": "Mochkla fel robinet",
  "providers": [
    {
      "id": "cmxa6k2ab0003moerx1y2z3w4",
      "name": "Karim Ben Salah",
      "rating": 4.8,
      "reviewCount": 23,
      "distanceKm": 2.4,
      "priceMin": 40
    }
  ]
}
```

| Field            | Type           | Values                                                                                                                                                                                                                                                                                                                                     |
| ---------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `conversationId` | string         | The conversation of this message: the one that was sent, or the new one                                                                                                                                                                                                                                                                    |
| `messageId`      | string         | The id of the saved answer (the assistant message). The app sends it to flag the answer (`POST /api/chat/flags`)                                                                                                                                                                                                                           |
| `reply`          | string         | The text to show, in the language and the script of the message (1 to 600 characters)                                                                                                                                                                                                                                                      |
| `category`       | string or null | A category slug (`plumbing`, `electricity`, `ac-repair`, `carpentry`, `painting`, `cleaning`, `locksmith`, `appliances`), or `null` when no trade fits                                                                                                                                                                                     |
| `urgency`        | string         | `low`, `normal` or `urgent`                                                                                                                                                                                                                                                                                                                |
| `action`         | string         | `ask_more`, `suggest_providers`, `open_booking`, `offer_save_need` or `answer` (what the app does next)                                                                                                                                                                                                                                    |
| `language`       | string         | `fr`, `ar`, `derja` (any script) or `en`                                                                                                                                                                                                                                                                                                   |
| `quickReplies`   | string[]       | 0 to 4 short answers (30 characters at most each) to the question of `reply`, in the language and script of the client. Not empty only when `action` is `ask_more`                                                                                                                                                                         |
| `summary`        | string or null | One short line (120 characters at most) that describes the problem, in the language and script of the client. Not `null` only with `suggest_providers` or `open_booking`                                                                                                                                                                   |
| `providers`      | object[]       | 0 to 3 providers of `category`, best first. Not empty only when `action` is `suggest_providers` (see below)                                                                                                                                                                                                                                |
| `need`           | string or null | The client's own words for what they look for, as written (100 characters at most). Not `null` only with `offer_save_need`: the app offers "Enregistrer ma demande" and sends it to `POST /api/needs`                                                                                                                                      |     |
| `providerId`     | string or null | The best provider of `category` (the first result of the search, near the client when `lat` and `lng` were sent). Not `null` only with `open_booking`: the app opens the booking screen for this provider, with the `category` and the `summary`. When the search finds nobody the server sends a plain `answer` instead of `open_booking` |

**`providers`.** With `action: "suggest_providers"` the server calls the search of providers
(`searchProviders` in `server/lib/search/query.ts`, the one behind `GET /api/providers`) with the `category` and, when
the request has `lat` and `lng`, the position, and keeps the first 3 results. The usual ranking applies:
nearest first with a position, best rated first without. The server adds no filter of its own: which
providers are listed at all is the rule of the search. Each provider has only these fields:

| Field         | Type           | Meaning                                                                           |
| ------------- | -------------- | --------------------------------------------------------------------------------- |
| `id`          | string         | The id of the provider profile (the same id as in the search)                     |
| `name`        | string         | The name of the provider                                                          |
| `rating`      | number         | The average rating (`ratingAvg` of the search)                                    |
| `reviewCount` | number         | The number of reviews (`ratingCount` of the search)                               |
| `distanceKm`  | number or null | Kilometres from `lat`/`lng`, one decimal; `null` when the request has no position |
| `priceMin`    | number or null | The lowest `priceMin` of the provider's services; `null` when no service has one  |

No e-mail, phone or password hash. If the search fails or finds nothing the answer is still `200` with
the reply and `providers: []`: the bot never answers an error because of the search. The position is
only used for the search; it is not stored and not sent to the model.

The answer is never cached (`Cache-Control: no-store`). The model also judges the message (`ok`, `off_topic`,
`abusive` or `harmful`, see [chatbot.md](chatbot.md#safety)); a message that is not `ok` is saved as flagged for
the admin. That judgment is **not** in the answer: the app only gets the fields above. The server removes phone numbers and e-mail
addresses from the message before it goes to the model; names and addresses are not removed. Dates and
times (`05-12-2026`, `2026-12-05`, `10:30`, `08.30-12.30`) are kept. The text that is **stored** is the
same cleaned text: the original message is never written in the database. The user message and the
reply are saved as two messages of the conversation.

| Error                  | When                                                                                                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `message` is missing, empty or longer than 1000 characters; `lat` or `lng` is out of range, not a number, or sent without the other; the body is not a JSON object (`fields.body`) |
| 401 `UNAUTHENTICATED`  | Not logged in                                                                                                                                                                      |
| 404 `NOT_FOUND`        | `conversationId` does not exist, or belongs to somebody else (the same answer for both)                                                                                            |
| 429 `RATE_LIMITED`     | The user sent more than 20 messages in the last 10 minutes (see below)                                                                                                             |

There is **no `503`** on this route. When Gemini and Groq both fail (not set up on the server, no answer in
8 seconds, refused, or an answer that is invalid twice), the server answers `200` with a **keyword
fallback**: a fixed reply in the language of the message, with the same fields (see
[chatbot.md](chatbot.md#fallback)); it suggests providers like any other `suggest_providers` answer. A message about gas, fire, sparks, an electric shock or somebody
who is hurt gets an emergency reply first (`urgency: "urgent"`, `category: null`, `action: "answer"`,
with the Protection Civile 198, and the SAMU 190 when somebody is hurt); a message with a known trade gets
`suggest_providers`; any other message gets `ask_more`. The app handles these replies like any other.
The user message and the fallback reply are saved like a normal exchange, and the message is never flagged.
Only a failure of our own database gives an error (`500`).

**Questions and quick replies.** Before it suggests providers, the bot may ask up to 3 short questions,
one per message, that anyone can answer by looking or listening ("where is it?", "since when?"). A
question has `action: "ask_more"` and `category: null`, and its `quickReplies` are the answers the client can
tap. The app (M10) shows them as chips under the reply; a tap sends the text of the chip as the next
`message` of the same conversation. When the problem is clear the bot answers `suggest_providers` (or
`open_booking`) with a `summary`, which the app uses to prefill the description of the booking (with `open_booking` also the `providerId` and the `category`). An
emergency is never a question: it has no chip and no summary. Both fields are always in the answer
(`[]` and `null` when empty), so the app does not test for their presence. `safety` is still not in the
answer.

**Rate limit.** A user can send 20 messages in any 10 minutes. The 21st gets:

```json
{ "error": { "code": "RATE_LIMITED", "message": "Too many requests. Try again later." } }
```

with `429` and a `Retry-After` header: the number of **seconds** to wait before the next message will be
accepted (at least 1). The app shows its own text ("Please wait a moment"), and can disable the send
button for that time. The limit is checked after the login and the validation, and **before** anything
is saved or any model is called: a refused message is not stored and costs nothing. A message that is
refused with `400` does not count. The counter is per user; it is kept in the memory of the server (see
[chatbot.md](chatbot.md#privacy-and-limits)).

## Reports

The client and the provider of a booking can report a problem about it (somebody who did not come,
bad work, a price dispute, their behaviour). An admin reads the reports and handles them. A report is **text only**: there is no
photo. Every answer of these routes is `Cache-Control: no-store`.

A report has a `reason` (`NO_SHOW`, `QUALITY`, `PRICE`, `BEHAVIOUR` or `OTHER`) and a `status`:

- `OPEN`: just sent, nobody looked at it yet.
- `IN_REVIEW`: an admin is handling it.
- `RESOLVED` or `REJECTED`: closed. A closed report can not be changed again.

### Report a problem

`POST /api/reports` (a client or a provider). Body:

| Field         | Type   | Rule                                                          |
| ------------- | ------ | ------------------------------------------------------------- |
| `bookingId`   | string | Required. A booking of the logged-in user                     |
| `reason`      | string | Required. `NO_SHOW`, `QUALITY`, `PRICE`, `BEHAVIOUR`, `OTHER` |
| `description` | string | Required. 10 to 1000 characters, trimmed                      |

Only a booking that was accepted can be reported: `ACCEPTED`, `IN_PROGRESS`, `COMPLETED`, or
`CANCELLED` after being accepted.

The author is the logged-in user and the status always starts as `OPEN`: a `status` or a `reporterId`
in the body is ignored. A user has one open report (`OPEN` or `IN_REVIEW`) per
booking; once it is closed they can report it again. Success: `201` with
`{ "report": { "id", "bookingId", "reason", "description", "status", "createdAt" } }`.
In the same transaction the other person of the booking (not the author) gets a `REPORT_RECEIVED`
notification: they have 48 hours to give their version (see Report response).

| Error                        | When                                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR`       | A field is missing or breaks a rule, or the body is not a JSON object                     |
| 401 `UNAUTHENTICATED`        | Not logged in                                                                             |
| 403 `FORBIDDEN`              | The caller is an admin                                                                    |
| 404 `NOT_FOUND`              | The booking does not exist, or it is not the caller's (the same answer for both)          |
| 409 `BOOKING_NOT_REPORTABLE` | The booking was never accepted: `PENDING`, `DECLINED`, or cancelled before being accepted |
| 409 `REPORT_ALREADY_EXISTS`  | The caller already has an open report about this booking                                  |

### List my reports

`GET /api/reports/mine?page=1&limit=20` (a client or a provider). Only the caller's own reports,
newest first; `page` and `limit` follow [Pagination](#pagination). Success: `200` with
`{ "items": [...], "page", "limit", "total" }`, each item like the `report` above. The admin's note
is not part of it.

| Error                  | When                    |
| ---------------------- | ----------------------- |
| 400 `VALIDATION_ERROR` | Invalid query parameter |
| 401 `UNAUTHENTICATED`  | Not logged in           |
| 403 `FORBIDDEN`        | An admin                |

### List the reports (admin)

`GET /api/admin/reports` (admin only), newest first.

| Parameter | Type    | Default | Rule                                                                         |
| --------- | ------- | ------- | ---------------------------------------------------------------------------- |
| `status`  | string  | all     | `OPEN`, `IN_REVIEW`, `RESOLVED` or `REJECTED` (capitals); no value lists all |
| `page`    | integer | `1`     | 1 or more                                                                    |
| `limit`   | integer | `20`    | from 1 to 50                                                                 |

Success: `200` with `{ "items": [...], "page", "limit", "total", "counts" }`. `counts` is the number of
reports in **each** status, whatever the filter (`{ "OPEN": 2, "IN_REVIEW": 1, "RESOLVED": 4, "REJECTED": 0 }`):
the chips of the admin screen show them. An item:

```json
{
  "id": "clx...",
  "reason": "NO_SHOW",
  "description": "The provider never came.",
  "status": "OPEN",
  "adminNote": null,
  "resolvedAt": null,
  "createdAt": "2026-12-17T10:00:00.000Z",
  "updatedAt": "2026-12-17T10:00:00.000Z",
  "reporter": { "id": "clx...", "name": "Leila Ben Salah" },
  "booking": {
    "id": "clx...",
    "status": "ACCEPTED",
    "scheduledAt": "2026-12-18T09:00:00.000Z",
    "client": { "id": "clx...", "name": "Leila Ben Salah" },
    "provider": { "id": "clx...", "name": "Sami Trabelsi" }
  }
}
```

`adminNote` is what the admin wrote when handling the report, and `resolvedAt` is when it was closed
(`RESOLVED` or `REJECTED`); both are `null` until then. The `reporter` is the client or the provider of the booking. The author, the client and the
provider are only `{ id, name }`:
no email, phone or password hash.
Errors: 400 for a bad `status`, `page` or `limit`; 401 and 403 as for every admin route.

### Handle a report (admin)

`PATCH /api/admin/reports/{id}` (admin only). Body `{ "status": "IN_REVIEW" | "RESOLVED" | "REJECTED",
"adminNote"? }`. `adminNote` is optional (up to 500 characters): it is kept on the report (a new note replaces the
previous one, a change without a note keeps it) and in the admin log. `OPEN` can not be
asked for: a report never goes back to it. Success: `200` with `{ "report": <item as above> }`.

| From                   | Can go to                           |
| ---------------------- | ----------------------------------- |
| `OPEN`                 | `IN_REVIEW`, `RESOLVED`, `REJECTED` |
| `IN_REVIEW`            | `RESOLVED`, `REJECTED`              |
| `RESOLVED`, `REJECTED` | nothing (closed)                    |

**Every change is logged.** In the same database transaction as the change, the server writes one row
of the admin log: `action` `REPORT_STATUS_CHANGED`, `targetType` `REPORT`, `targetId` the report id,
`adminId` the admin who called, and a `note` like `OPEN -> RESOLVED`, followed by `: ` and the note of
the admin when there is one. The status and its log row succeed or fail together. The change is one
conditional update, so two admins who click at the same moment can not both win.

| Error                    | When                                                                                          |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR`   | `status` is missing or not allowed, `adminNote` is too long, or the body is not a JSON object |
| 404 `NOT_FOUND`          | There is no report with this id                                                               |
| 409 `INVALID_TRANSITION` | The report's status does not allow it (a closed report, or `IN_REVIEW` again)                 |
| 500 `INTERNAL_ERROR`     | The change or its log row failed: nothing was changed                                         |

### Report response

`POST /api/reports/{id}/response` (client or provider). The version of the person the report is about
(the other person of the booking than the author). Body `{ "text", "photos"? }`: `text` 10 to 1000
characters; `photos` at most 3 urls (`https://` or a path) of the uploads. One answer only, within 48 hours
of the creation of the report, and not once an admin closed the report. Answers `201 { "response": { id,
text, photos, createdAt } }`, `no-store`.

| Error                        | When                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR`       | The text is missing, too short or too long, or a photo is not valid           |
| 401, 403                     | Not logged in, or an admin                                                    |
| 404 `NOT_FOUND`              | No such report, or it is not about the caller (the same answer for both)      |
| 409 `RESPONSE_ALREADY_SENT`  | The person already answered                                                   |
| 409 `RESPONSE_WINDOW_CLOSED` | More than 48 hours since the report was made, or the report is already closed |

### Report decision (admin)

`POST /api/admin/reports/{id}/decision` (admin only). Body `{ "outcome": "NO_ACTION" | "WARNING" | "CREDIT"
| "SUSPENSION", "reason", "userId"? }`. The `reason` is required (5 to 500 characters): both people receive
the outcome and the reason. `userId` is who is warned or suspended; by default the person the report is
about, and it must be the client or the provider of the booking (an admin can turn a false report against
its author). In ONE transaction the server closes the report, gives the warning if there is one, writes
the admin log and notifies the author and the other person (`REPORT_DECIDED`).

| Outcome      | The report becomes | What else                                                                                 |
| ------------ | ------------------ | ----------------------------------------------------------------------------------------- |
| `NO_ACTION`  | `REJECTED`         | Nothing                                                                                   |
| `WARNING`    | `RESOLVED`         | A normal warning: the steps of "Give a warning" apply (3 in 3 months = 7 days suspension) |
| `CREDIT`     | `RESOLVED`         | A "geste commercial", only recorded: the app has no payment, nothing is refunded          |
| `SUSPENSION` | `RESOLVED`         | A serious warning: suspended until an admin lifts it                                      |

The report keeps `outcome` and the `reason` as its `adminNote`. The log row is `REPORT_STATUS_CHANGED` with
the note `OPEN -> RESOLVED: WARNING: <reason>` (and `USER_WARNED`, `USER_SUSPENDED` of the warning).
Answers `200 { "report": { id, status, outcome, adminNote, resolvedAt }, "effects": <as "Give a warning"> | null }`.

| Error                    | When                                                                 |
| ------------------------ | -------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR`   | No outcome, an unknown one, no reason, or a reason too short or long |
| 404 `NOT_FOUND`          | No such report, or the user does not exist (or is an admin)          |
| 409 `INVALID_TRANSITION` | The report is already closed                                         |
| 409 `USER_NOT_IN_REPORT` | `userId` is not the client or the provider of the booking            |
| 500 `INTERNAL_ERROR`     | Nothing was changed                                                  |

## Warnings

Task M37. An admin gives a warning to a user after a report; the server applies the steps by itself
(see [admin.md](admin.md), "Dispute resolution guide"). All routes are for an `ADMIN` (401 without a login,
403 for anybody else) and are never cached. Errors have the usual shape `{ error: { code, message } }`.

### Give a warning

`POST /api/admin/users/{id}/warnings`, `{id}` is the id of the **user** (not of the provider profile).

| Field      | Type   | Rule                                                                                                    |
| ---------- | ------ | ------------------------------------------------------------------------------------------------------- |
| `reportId` | string | Required. The report the warning comes from; the user must be the client or the provider of its booking |
| `reason`   | string | Required: `NO_SHOW`, `QUALITY`, `PRICE`, `BEHAVIOUR` or `OTHER`                                         |
| `severity` | string | `NORMAL` (default) or `SERIOUS`                                                                         |
| `note`     | string | Optional, 500 characters at most; copied in the admin log                                               |

Answers `201 { warning, effects }`:

```json
{
  "warning": {
    "id": "cm...",
    "userId": "cm...",
    "reportId": "cm...",
    "reason": "NO_SHOW",
    "severity": "NORMAL",
    "note": null,
    "createdAt": "2027-03-15T10:00:00.000Z",
    "admin": { "id": "cm...", "name": "Admin ProxiService" }
  },
  "effects": {
    "warningsInLast3Months": 2,
    "suspendedUntil": null,
    "suspendedIndefinitely": false,
    "rankingPenaltyUntil": "2027-06-15T10:00:00.000Z",
    "confirmEachBooking": false
  }
}
```

The steps, counted over the last 3 months (the new warning included): 2nd warning, a **provider** gets
`rankingPenaltyUntil` (3 months; the ranking reads `providerProfile.rankingPenaltyUntil > now`); 3rd
warning, `suspendedUntil` is 7 days ahead; a `SERIOUS` warning, `suspendedIndefinitely` is `true`
until an admin lifts it. A **client** with 3 `NO_SHOW` warnings (all time) gets
`confirmEachBooking: true`. A suspended user cannot log in (403 `ACCOUNT_SUSPENDED`) and the token they
hold stops working at once (the usual 401). The suspension of 7 days ends by itself. A step never
shortens a penalty that is already longer. The warning, its steps and the rows of the admin log
(`USER_WARNED`, and `USER_SUSPENDED` when a suspension starts) are one transaction.

| Status | Code                 | When                                                                                    |
| ------ | -------------------- | --------------------------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`   | Missing report or reason, bad severity, note too long                                   |
| 404    | `NOT_FOUND`          | The user (an admin or a deleted account counts as unknown) or the report does not exist |
| 409    | `USER_NOT_IN_REPORT` | The user is neither the client nor the provider of the booking of the report            |

### List the warnings of a user

`GET /api/admin/users/{id}/warnings` answers `200 { warnings, summary }`: the warnings newest first (100 at
most, same fields as above) and `summary`: `total`, `warningsInLast3Months`, `suspendedUntil` (null
when over), `suspendedIndefinitely`, `rankingPenaltyUntil` (null when over), `confirmEachBooking`. 404 for
an unknown user.

### Lift a suspension

`DELETE /api/admin/users/{id}/suspension`, optional body `{ "note": "..." }` (500 characters at most).
Answers `200 { "lifted": true }`, 404, or 409 `NOT_SUSPENDED` when there is nothing to lift. Written in the
admin log (`USER_SUSPENSION_LIFTED`). It does not remove the warnings.

### Booking evidence

`GET /api/admin/bookings/{id}/evidence?reportId={reportId}` (admin only). The **case file** of a report:
everything an admin needs to decide it, in one answer. An admin is not a participant of the booking, so
this is the only route that shows the chat and the dates. `reportId` is required and must be a report of
this booking: a booking that nobody reported has no case file. **Every opening is written in the admin
log** (`REPORT_OPENED`, `targetType` `REPORT`, `targetId` the report id, with the admin and the time), and
a refused call writes nothing. `no-store`. Answers `200 { evidence }`, 400 (no `reportId`), 401, 403, or 404
when the booking does not exist or has no such report.

```json
{
  "evidence": {
    "booking": {
      "id": "cm4bk0001",
      "status": "ACCEPTED",
      "scheduledAt": "2027-01-05T09:00:00.000Z",
      "address": "Rue de la République, Ben Arous",
      "description": "Fuite chauffe-eau.",
      "createdAt": "2027-01-01T10:00:00.000Z",
      "service": { "id": "cm4sv0001", "title": "Dépannage plomberie" }
    },
    "client": { "userId": "cm4us0001", "name": "Leila" },
    "provider": { "userId": "cm4us0002", "profileId": "cm4pp0001", "name": "Sami" },
    "timeline": [
      { "status": "PENDING", "at": "2027-01-01T10:00:00.000Z", "by": "CLIENT" },
      { "status": "ACCEPTED", "at": "2027-01-02T10:00:00.000Z", "by": "PROVIDER" }
    ],
    "messages": [
      {
        "id": "cm4ms0001",
        "sender": "CLIENT",
        "text": "Vous êtes où ?",
        "createdAt": "2027-01-05T09:10:00.000Z",
        "readAt": null
      }
    ],
    "messagesTruncated": false,
    "reports": [
      {
        "id": "cm4rp0001",
        "reason": "NO_SHOW",
        "status": "OPEN",
        "filedBy": "CLIENT",
        "createdAt": "2027-01-05T10:00:00.000Z"
      }
    ],
    "review": { "rating": 1, "comment": "Jamais venu.", "createdAt": "2027-01-06T08:00:00.000Z" },
    "case": {
      "reportId": "cm4rp0001",
      "respondent": { "userId": "cm4us0002", "side": "PROVIDER" },
      "responseDeadline": "2027-01-07T10:00:00.000Z",
      "response": {
        "text": "Le client était absent.",
        "photos": ["/uploads/porte.jpg"],
        "createdAt": "2027-01-05T18:00:00.000Z"
      },
      "responseStatus": "ANSWERED",
      "decision": null
    },
    "estimate": null,
    "finalPrice": null,
    "enRouteAt": null,
    "arrivedAt": null,
    "photos": null,
    "history": {
      "client": {
        "userId": "cm4us0001",
        "name": "Leila",
        "reportsAgainst": 0,
        "cancelledBookings": 1,
        "completedBookings": 3,
        "warnings": { "total": 0, "inLast3Months": 0, "noShow": 0, "latest": [] },
        "rating": null
      },
      "provider": {
        "userId": "cm4us0002",
        "name": "Sami",
        "reportsAgainst": 1,
        "cancelledBookings": 1,
        "completedBookings": 12,
        "warnings": {
          "total": 1,
          "inLast3Months": 1,
          "noShow": 1,
          "latest": [
            {
              "id": "cm4wn0001",
              "reason": "NO_SHOW",
              "severity": "NORMAL",
              "createdAt": "2027-01-06T09:00:00.000Z"
            }
          ]
        },
        "rating": { "average": 4.5, "count": 8 }
      }
    }
  }
}
```

- `timeline`: each status with its date and who made the change (`CLIENT` or `PROVIDER`; only a client
  can cancel, so a cancellation is the client's, dated by the last update of the booking). Oldest first.
- `review`: the review of the client, or `null`.
- `case`: the report that was opened. `respondent` is the person it is about. `response` is their version
  (text and photos), `responseStatus` is `ANSWERED`, `WAITING` (inside the 48 hours of `responseDeadline`)
  or `NO_ANSWER` (nothing was sent and the time is over, or the report was closed first). `decision` is
  what the admin decided (`{ outcome, reason, at }`), `null` while the report is open.
- `messages`: the chat, oldest first, 500 at most (`messagesTruncated` is `true` beyond). `sender` is the
  role in this booking.
- `reports`: all the reports of this booking, with who filed them.
- `history`: for each person, the reports filed against them on any booking, their cancelled and
  completed bookings, their warnings (`inLast3Months` is the window of the warning steps; `latest` is the
  5 newest) and the rating of a provider (`null` for a client).
- **Fields that come from pull requests that are not merged are `null`** and will be filled by those
  pull requests without a change of the route: `estimate` and `finalPrice` (#153, #135), `enRouteAt` and
  `arrivedAt` (the "En route" button, not built), `photos` (before / after, branch `feature/job-photos`).

### Confirming each booking

A client with 3 no-show warnings has `confirmEachBooking` set (see "Warnings"). For that client,
`POST /api/bookings` without `"confirmed": true` in the body answers `409 CONFIRMATION_REQUIRED` and
creates nothing; the app asks "Confirmez-vous ce rendez-vous ?" and sends the same request again with
`"confirmed": true`. Other clients are not affected and may omit the field. The check is in
`lib/admin/booking-confirmation.ts`; the route that calls it is part of the patch for Imen.

## Categories

| Method | Path              | Who can call it   |
| ------ | ----------------- | ----------------- |
| `GET`  | `/api/categories` | Anyone (no login) |

### List the categories

`GET /api/categories` (no login)

Ordered by French name. `providerCount` is the number of providers listed for the category: the
same providers that `GET /api/providers?category={slug}` finds. Only `APPROVED` providers are listed
and counted: a `PENDING` or `SUSPENDED` provider is not (a provider is listed when it is approved and
has at least one service). A provider "En pause" ([Provider pause](#provider-pause)) is not counted, as the
search does not find them. The answer is cached for an hour (`Cache-Control: public, s-maxage=3600`), so a
count can be up to an hour old. No request body. Success: `200`.

```json
{
  "items": [
    {
      "id": "cm4ct0001",
      "slug": "plumbing",
      "nameFr": "Plomberie",
      "nameAr": "سباكة",
      "nameEn": "Plumbing",
      "icon": "water",
      "providerCount": 12
    }
  ]
}
```

## Favourites

| Method   | Path                           | Who can call it |
| -------- | ------------------------------ | --------------- |
| `GET`    | `/api/favourites`              | Client          |
| `PUT`    | `/api/favourites/{providerId}` | Client          |
| `DELETE` | `/api/favourites/{providerId}` | Client          |

The providers the **logged-in client** saved. The owner is found from the token. A provider or an admin
gets `403 FORBIDDEN`, a request without a valid token gets `401 UNAUTHENTICATED`. `{providerId}` is the ID
of the provider **profile** (the same id as `GET /api/providers/{id}`). Every answer is
`Cache-Control: no-store`.

### List my favourites

`GET /api/favourites?page=1&limit=20`. `page` and `limit` follow [Pagination](#pagination). Newest
favourite first. Success: `200` with `{ "items": [...], "page": 1, "limit": 20, "total": 2 }`. Each item is
**the same object as an item of `GET /api/providers`** (see [Public provider](#public-provider)): the
name, bio, delegation, position, rating, categories and services, never the phone or the email.

Only providers that are **listed** appear (an `APPROVED` provider with at least one service): a favourite
whose provider was suspended or has no service any more is kept but not shown, and `total` does not count
it. It shows again if the provider is listed again. An empty list is `{ "items": [], "page": 1, "limit": 20,
"total": 0 }`, not an error. A bad `page` or `limit` is a `400 VALIDATION_ERROR`.

### Save a provider

`PUT /api/favourites/{providerId}`. No body. Success: `200` with `{ "providerId": "cm4pp0001", "favourite":
true }`. It is **idempotent**: saving a provider that is already a favourite is still `200`, and there is still
only one favourite.

| Error           | When                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| 404 `NOT_FOUND` | The provider does not exist or is not listed (`PENDING`, `SUSPENDED`, no service), like `GET /api/providers/{id}` |

### Remove a favourite

`DELETE /api/favourites/{providerId}`. No body. Success: `200` with `{ "providerId": "cm4pp0001",
"favourite": false }`. It is **idempotent**: removing a provider that is not a favourite, or that does not
exist any more, is still `200`. A client can only remove their own favourites.

## Database fields

**Status: agreed with Rania (schema owner) on 2026-12-01.**

The base is the schema on the branch `feature/db-schema` (commit `d0dadd0`). "To add" marks what this
contract needs and that commit does not have yet:

- Rania adds the three `Booking` dates in task R1, before the first migration.
- `ReviewPhoto` and the `photos` relation are added in task I17, with their own migration, reviewed
  by Rania.
- `Notification` does not change. `type` is a string, so new values need no migration.
- `AdminAction` (task M21, migration `add_admin_action_log`, reviewed by Rania) is the log of what the admins do:
  `id`, `adminId` (relation to the admin `User`, `onDelete: Restrict`), `action` (`PROVIDER_APPROVED`,
  `PROVIDER_SUSPENDED`, `REPORT_STATUS_CHANGED`, `CHAT_FLAG_REVIEWED`, `USER_WARNED`, `USER_SUSPENDED`,
  `USER_SUSPENSION_LIFTED`, `REPORT_OPENED`), `targetType` (`PROVIDER`, `REPORT`, `CHAT_MESSAGE`, `USER`), `targetId` (no foreign key), `note?`, `createdAt`; indexes on `createdAt` and on
  (`targetType`, `targetId`). It only adds a table. The routes come in the next steps of M21.
- `UserWarning` (task M37, migration `add_user_warnings`, to be reviewed by Rania) is a warning an admin gives to a user after a report:
  `id`, `userId` and `adminId` (relations to `User`, `onDelete: Restrict`), `reportId` (relation to `Report`, `onDelete: Restrict`),
  `reason` (the `ReportReason` values), `severity` (`NORMAL` or `SERIOUS`), `note?` (500 characters), `createdAt`; index on
  (`userId`, `createdAt`). The same migration adds to `users`: `suspendedUntil?`, `suspendedIndefinitely` (default false),
  `confirmEachBooking` (default false); to `provider_profiles`: `rankingPenaltyUntil?`; and the values `USER_WARNED`,
  `USER_SUSPENDED`, `USER_SUSPENSION_LIFTED` (`AdminActionType`) and `USER` (`AdminTargetType`).
- `ReportResponse` (task M37, migration `add_report_responses`, to be reviewed by Rania) is the version of the person a
  report is about: `id`, `reportId` (unique, relation to `Report`, `onDelete: Restrict`), `responderId` (relation to `User`,
  `onDelete: Restrict`), `text`, `photos?` (JSON list of urls), `createdAt`. The same migration adds `reports.outcome?`
  (`ReportOutcome`: `NO_ACTION`, `WARNING`, `CREDIT`, `SUSPENSION`). The migration `add_report_opened_log` adds the value
  `REPORT_OPENED` to `AdminActionType`.
- `Report` (task I18, migration `add_reports`, to be reviewed by Rania) is a problem that the client or the provider of a
  booking reports about it: `id`, `reporterId` (relation to their `User`, `onDelete: Restrict`), `bookingId`
  (relation to `Booking`, `onDelete: Restrict`), `reason` (`NO_SHOW`, `QUALITY`, `PRICE`, `BEHAVIOUR`, `OTHER`),
  `description` (text), `status` (`OPEN`, `IN_REVIEW`, `RESOLVED`, `REJECTED`, default `OPEN`), `adminNote?`,
  `resolvedAt?`, `createdAt`, `updatedAt`;
  one open report per person and booking (checked by the route); indexes on (`reporterId`, `bookingId`), on
  (`status`, `createdAt`) and on `bookingId`. The migration only adds the table.
- `ProviderProfile.pausedUntil` (task R22, migration `add_provider_pause`, written by hand, to be reviewed by Rania)
  is "Disponible / En pause" ([Provider pause](#provider-pause)): `DateTime?`, `NULL` = available. The
  migration only adds the nullable column.

| Model          | Fields already in the schema                                                                                              | To add                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `Booking`      | `id`, `clientId`, `providerId`, `serviceId?`, `scheduledAt`, `address`, `description`, `status`, `createdAt`, `updatedAt` | `acceptedAt?`, `startedAt?`, `completedAt?`         |
| `Review`       | `id`, `bookingId` (unique), `clientId`, `providerId`, `rating`, `comment`, `createdAt`                                    | relation `photos`                                   |
| `ReviewPhoto`  | model does not exist                                                                                                      | `id`, `reviewId`, `data` (`MediumText`), `position` |
| `Notification` | `id`, `userId`, `type`, `title`, `body`, `data?` (JSON), `readAt?`, `createdAt`                                           | nothing                                             |

`BookingStatus` has the seven values `PENDING`, `ACCEPTED`, `DECLINED`, `IN_PROGRESS`, `COMPLETED`,
`CANCELLED` and `EXPIRED`.
