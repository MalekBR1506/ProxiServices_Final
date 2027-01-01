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

| HTTP | `code`                   | When                                                                                       |
| ---- | ------------------------ | ------------------------------------------------------------------------------------------ |
| 400  | `VALIDATION_ERROR`       | The body or a query parameter is missing, has the wrong type or breaks a rule              |
| 400  | `INVALID_SLOT`           | A booking time that is not a bookable slot (see Create a booking)                          |
| 400  | `OUT_OF_RANGE`           | A booking day in the past or more than 28 days ahead                                       |
| 401  | `UNAUTHENTICATED`        | No token, or the token is invalid, expired, or from before the last password change        |
| 401  | `INVALID_CREDENTIALS`    | Login with a wrong email or a wrong password                                               |
| 400  | `INVALID_CODE`           | The 6-digit code is wrong, expired, already used, or there is none                         |
| 403  | `FORBIDDEN`              | The user's role is not allowed to do this                                                  |
| 403  | `ACCOUNT_SUSPENDED`      | Login of a provider that an admin suspended (the password was right)                       |
| 429  | `RATE_LIMITED`           | Too many requests to a route that limits them (see Forgot password); wait `Retry-After`    |
| 404  | `NOT_FOUND`              | The resource does not exist, or it belongs to someone else                                 |
| 409  | `EMAIL_TAKEN`            | Register with an email that already has an account                                         |
| 409  | `SLOT_TAKEN`             | The provider already has an active booking at that time                                    |
| 409  | `INVALID_TRANSITION`     | The booking (or the provider, for an admin) cannot go from its status to the requested one |
| 409  | `EMAIL_NOT_VERIFIED`     | An admin tried to approve a provider whose email is not verified yet                       |
| 409  | `BOOKING_TOO_EARLY`      | A job cannot be started before the day of the booking                                      |
| 409  | `BOOKING_NOT_REPORTABLE` | A report was sent for a booking that was never accepted                                    |
| 409  | `REPORT_ALREADY_EXISTS`  | The caller already has an open report about this booking                                   |
| 409  | `BOOKING_NOT_COMPLETED`  | A review was sent for a booking that is not `COMPLETED`                                    |
| 409  | `REVIEW_ALREADY_EXISTS`  | The booking already has a review                                                           |
| 500  | `INTERNAL_ERROR`         | A change and its log could not be saved: nothing was changed (see Admin)                   |

The `message` is in English and meant for developers. The app shows its own translated text, chosen
from `code`.

## Authentication

| Method | Path                 | Who can call it  |
| ------ | -------------------- | ---------------- |
| `POST` | `/api/auth/register` | Anyone           |
| `POST` | `/api/auth/login`    | Anyone           |
| `GET`  | `/api/auth/me`       | Anyone logged in |
| `POST` | `/api/auth/refresh`  | Anyone logged in |

Register or log in to get a **token**, and send it in the header `Authorization: Bearer <token>` on
every route that needs a login. A token is valid for **30 days**. The app renews it at each start (see "Renew the token"), so a user who
opens the app at least once a month stays logged in; after 30 days without use the user logs in again.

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
  "createdAt": "2026-12-01T10:00:00.000Z",
  "emailVerified": true
}
```

| Field           | Type           | Notes                                                                                                    |
| --------------- | -------------- | -------------------------------------------------------------------------------------------------------- |
| `id`            | string         | The ID of the user account (not of the provider profile)                                                 |
| `name`          | string         |                                                                                                          |
| `email`         | string         | Always lowercase                                                                                         |
| `phone`         | string or null | `+216` followed by 8 digits. `null` only for a deleted account, which can not log in (R17)               |
| `role`          | string         | `CLIENT`, `PROVIDER` or `ADMIN`                                                                          |
| `createdAt`     | string         | ISO 8601 date                                                                                            |
| `emailVerified` | boolean        | `true` once the user typed the code that was sent to the email (see Verify email). The date is not shown |

Every answer that has a user (register, login, reset password, verify email and `GET /api/auth/me`)
has this same object. A user who is not verified can still use the app.

### Register

`POST /api/auth/register` (anyone)

| Field      | Type   | Required | Rule                                                                                                                                                                    |
| ---------- | ------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`     | string | yes      | 2 to 60 characters (spaces around are removed)                                                                                                                          |
| `email`    | string | yes      | A valid email, 254 characters at most. It is stored in lowercase                                                                                                        |
| `phone`    | string | yes      | A Tunisian number: 8 digits starting with 2 to 9, with or without `+216`. Spaces, dots and dashes are allowed (`22 123 456`, `+216 22123456`). Stored as `+216XXXXXXXX` |
| `password` | string | yes      | At least 8 characters, with at least one letter and one digit, and **at most 72 bytes** (a letter with an accent or an Arabic letter counts for 2 bytes)                |
| `role`     | string | yes      | `CLIENT` or `PROVIDER` (nobody can register as `ADMIN`: admin accounts are made by the seed)                                                                            |
| `language` | string | no       | `fr`, `ar` or `en`: the language of the verification email. `fr` if not given                                                                                           |

```json
{
  "name": "Amine Gharbi",
  "email": "client@proxiservice.tn",
  "phone": "22 123 456",
  "password": "Demo1234",
  "role": "CLIENT"
}
```

Fields that are not listed are ignored.

Success: `201` with `{ "token": "<jwt>", "user": <user object> }`. The new user is logged in, with
`emailVerified` `false`. A 6-digit code is sent to the email (after the answer is sent, so it does not
slow it down): the user types it in the app (see Verify email), or asks for a new one (see Resend the
code). If the email can not be sent, the account is created anyway and the user can ask for a new code.

A user who registers as `PROVIDER` also gets an empty provider profile (no bio, no delegation, no
services yet). The provider is not listed by `GET /api/providers` until an admin approves it
(`status` `APPROVED`) and the profile has at least one service.

| Error                  | When                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | A field is missing or breaks a rule; or the body is not valid JSON (`fields.body`) |
| 409 `EMAIL_TAKEN`      | An account with this email already exists                                          |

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

### Forgot password

`POST /api/auth/forgot-password` (anyone)

The user asks for a 6-digit code, which is sent to their email. There is no link: the app asks for the
code, then for the new password (see Reset password).

| Field      | Type   | Required | Rule                                                             |
| ---------- | ------ | -------- | ---------------------------------------------------------------- |
| `email`    | string | yes      | A valid email (case is ignored)                                  |
| `language` | string | no       | `fr`, `ar` or `en`: the language of the email. `fr` if not given |

```json
{ "email": "client@proxiservice.tn", "language": "fr" }
```

Success: `200` with `{ "ok": true }`. **The answer is always the same for a well-formed request**,
whether the email has an account or not, so it does not tell who has an account. The email is sent
after the answer, so the time of the answer does not tell either. Only an email that has an account
receives a code (a suspended provider does not).

The code is valid for 15 minutes. Asking again cancels the old code. Only a hash of the code is
stored.

| Error                  | When                                                                              |
| ---------------------- | --------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `email` is missing or malformed, or `language` is not one of the three            |
| 429 `RATE_LIMITED`     | More than 5 requests in 15 minutes from the same IP address or for the same email |

On `429`, the `Retry-After` header says in how many seconds to try again. The email is counted even
when it has no account, so the `429` does not tell who has one. The counters are kept in the memory
of the server: with several instances of the server, each one counts for itself.

### Check reset code

`POST /api/auth/check-reset-code` (anyone)

The app calls it before it asks for the new password, so a wrong code is refused at once. The body is
`email` and `code`, with the same rules as in Reset password.

Success: `200` with `{ "valid": true }`. The code is **not** used up, and a right code does not count
as one of its 5 tries. A wrong one does: the tries are shared with Reset password.

| Error                  | When                                                          |
| ---------------------- | ------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `email` or `code` is missing or malformed                     |
| 400 `INVALID_CODE`     | The same cases as in Reset password, all with the same answer |
| 429 `RATE_LIMITED`     | More than 5 requests in 15 minutes from the same IP address   |

### Reset password

`POST /api/auth/reset-password` (anyone)

| Field         | Type   | Required | Rule                                                    |
| ------------- | ------ | -------- | ------------------------------------------------------- |
| `email`       | string | yes      | The email that received the code (case is ignored)      |
| `code`        | string | yes      | The 6 digits of the code, as text (leading zeros count) |
| `newPassword` | string | yes      | The same rules as `password` in Register                |

```json
{ "email": "client@proxiservice.tn", "code": "048213", "newPassword": "Nouveau1234" }
```

Success: `200` with `{ "token": "<jwt>", "user": <user object> }`, exactly like the login: the user is
logged in with the new password. The code is used up. The password change is recorded, and
`passwordChangedAt` is set; the email is marked as verified, because the code reached its inbox.

A wrong code, an expired code, a code that was already used, an email that has no account and a
suspended provider all give **the same** `400 INVALID_CODE`, so the answer does not tell what is
wrong. A code can be tried **5 times**: after that it is dead, even if the next try is right, and the
user must ask for a new one.

| Error                  | When                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | A field is missing or malformed (the code is not 6 digits, the password breaks a rule) |
| 400 `VALIDATION_ERROR` | `fields.newPassword`: it is the current password (right code, not used up)             |
| 400 `INVALID_CODE`     | The code is wrong, expired, already used, dead (5 tries), or there is none             |
| 429 `RATE_LIMITED`     | More than 5 requests in 15 minutes from the same IP address                            |

### Change password

`POST /api/auth/change-password` (anyone logged in). Send `Authorization: Bearer <token>`.

| Field             | Type   | Required | Rule                                                           |
| ----------------- | ------ | -------- | -------------------------------------------------------------- |
| `currentPassword` | string | yes      | The password in use                                            |
| `newPassword`     | string | yes      | The same rules as `password` in Register                       |
| `language`        | string | no       | `fr` (default), `ar` or `en`: the language of the alert e-mail |

Success: `200` with `{ "token": "<jwt>", "user": <user object> }`. `passwordChangedAt` is set, so every
token issued before is refused: the app replaces its token with this one. A pending reset code is
cancelled. An e-mail "your password was changed" (date and time in Tunisia, "if this was not you, reset your
password") is sent to the address of the account; if it can not be sent, the change still succeeds.

| Error                  | When                                                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | A field is missing or breaks a rule, `fields.currentPassword` (wrong) or `fields.newPassword` (same as the current one) |
| 401 `UNAUTHENTICATED`  | Not logged in                                                                                                           |
| 429 `RATE_LIMITED`     | More than 5 requests in 15 minutes for the same account                                                                 |

### Verify email

`POST /api/auth/verify-email` (anyone logged in). Send `Authorization: Bearer <token>`.

| Field  | Type   | Required | Rule                                                    |
| ------ | ------ | -------- | ------------------------------------------------------- |
| `code` | string | yes      | The 6 digits of the code, as text (leading zeros count) |

```json
{ "code": "048213" }
```

Success: `200` with `{ "user": <user object> }`, with `emailVerified` `true`. The app replaces the user
it keeps with this one. If the email was verified already, the answer is the same `200` and the code is
not checked.

A wrong code, an expired code and a code that was already used all give **the same**
`400 INVALID_CODE`. A code can be tried **5 times**: after that it is dead, even if the next try is
right, and the user must ask for a new one (see Resend the code). The code is valid for 15 minutes.

| Error                  | When                                                                             |
| ---------------------- | -------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `code` is missing or is not 6 digits                                             |
| 400 `INVALID_CODE`     | The code is wrong, expired, already used, dead (5 tries), or there is none       |
| 401 `UNAUTHENTICATED`  | Not logged in                                                                    |
| 429 `RATE_LIMITED`     | More than 5 requests in 15 minutes from the same IP address or for the same user |

A provider must have a verified email before an admin can approve them (see Admin, "Providers").
Resetting a password with the code that was sent by email (see Reset password) also verifies the email.

### Resend the code

`POST /api/auth/resend-code` (anyone logged in). Send `Authorization: Bearer <token>`.

The body is optional: `{ "language": "fr" }` (`fr`, `ar` or `en`, `fr` if not given).

Success: `200` with `{ "ok": true }`. A new code is sent to the email, after the answer is sent. The old
code is cancelled. If the email is verified already, the answer is the same `200` and nothing is sent.

| Error                  | When                                                                             |
| ---------------------- | -------------------------------------------------------------------------------- |
| 400 `VALIDATION_ERROR` | `language` is not one of the three, or the body is not valid JSON                |
| 401 `UNAUTHENTICATED`  | Not logged in                                                                    |
| 429 `RATE_LIMITED`     | More than 5 requests in 15 minutes from the same IP address or for the same user |

On `429`, the `Retry-After` header says in how many seconds to try again. The counters are kept in the
memory of the server: with several instances of the server, each one counts for itself.

### Current user

`GET /api/auth/me` (anyone logged in). Send `Authorization: Bearer <token>`.

No body. Success: `200` with `{ "user": <user object> }`. The user is read from the database, so
`role` is the current one. The response is `Cache-Control: no-store`.

| Error                 | When                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| 401 `UNAUTHENTICATED` | No token, an invalid or expired token, a token from before the last password change, or the user was deleted |

A user who deleted their account (see [Delete my account](#delete-my-account)) gets this 401 too,
with the token they already hold. A provider that an admin suspended also gets this 401 on every route: the app then signs them out, and the login answers 403 `ACCOUNT_SUSPENDED`.

The 401 is always the same, whatever is wrong with the token: message `Not logged in.` and header
`WWW-Authenticate: Bearer`. A server without `JWT_SECRET` answers a
server error, not a 401.

### Renew the token

`POST /api/auth/refresh` (anyone logged in). No body. The app calls it when it starts and saves the token
of the answer. Success: `200` with `{ "token": "...", "user": { ... }, "renewed": true }`.

- A token that was issued **1 day ago or more** is replaced by a **new token valid for 30 days**
  (`renewed: true`). The role of the new token is the current one of the database.
- A younger token is given back as it is (`renewed: false`), so opening the app often does not sign a token
  each time.
- The user is the [user object](#the-user-object) read from the database, like `GET /api/auth/me`, so the app
  can use this route instead of `me`.
- It uses the same guard as every private route: a token that is expired, forged, or whose user was deleted
  or suspended gets `401 UNAUTHENTICATED`. A token that was issued before the last password change is also
  refused once the password routes are merged (they use the same guard), so a password change or a reset
  logs the other sessions out.

| Error                 | When                                                        |
| --------------------- | ----------------------------------------------------------- |
| 401 `UNAUTHENTICATED` | No token, or an invalid, expired or stale token, or no user |
| 429 `RATE_LIMITED`    | More than 20 calls in 1 hour for the same account           |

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

**A password change ends the other sessions.** When a password is reset (see Reset password) or
changed, the server records the moment (`passwordChangedAt`). From then on, a token that was issued
**before** that moment gets the usual `401 UNAUTHENTICATED` on every protected route, whatever its
expiry date: someone who took a phone, or knew the old password, is logged out everywhere. The token
that the reset or the change returns is issued after it and keeps working, and so does a new login.
The app already handles it: on a `401` it deletes the token and opens the login. The dates are compared
in whole seconds (a token has the precision of a second), so a token that was issued in the very same
second as the change, before it, is not refused: a window of one second. A user who never changed their
password is not concerned.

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

`GET /api/admin/stats` (admin only). No parameters. Success: `200` with `{ "stats": { ... } }`.
Everything is counted by the database. Every key is always present: a value with nothing to count is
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
        "CANCELLED": 1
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
    ]
  }
}
```

| Field                         | Meaning                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| `users`                       | Accounts by role (`total` is the sum)                                                        |
| `providers`                   | Provider profiles by validation status                                                       |
| `reviews`                     | Number of reviews, and the average rating rounded to 1 decimal (`null` when there is none)   |
| `bookings.byStatus`           | Bookings by status, the six values of `BookingStatus`                                        |
| `bookings.thisWeek`           | Bookings **made** this week (`createdAt`); it is the last item of `bookingsPerWeek`          |
| `reports.open`                | Reports still to handle: status `OPEN` or `IN_REVIEW`                                        |
| `reports.avgResolutionDays`   | Average days from the creation of a closed report to its closing, 1 decimal (`null` if none) |
| `bookingsPerWeek`             | The last 8 weeks, **oldest first**, with `0` for a week without a booking                    |
| `bookingsPerWeek[].weekStart` | The Monday of the week, `YYYY-MM-DD`                                                         |

A week starts on **Monday at 00:00 in Tunis time (Africa/Tunis)**, not in UTC: a booking made on
Sunday at 23:59 in Tunis is in the old week, one made on Monday at 00:00 is in the new one.

Not in the answer yet:

- The bookings by trade ("Par métier" of the overview screen) and a choice of period (7 days,
  30 days, 12 months): on request, when the overview screen needs them.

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

A provider can only be approved once their email is verified: otherwise the answer is
`409 EMAIL_NOT_VERIFIED` and nothing changes. Suspending does not need it. Until the provider types the
code that was sent to them (see Verify email), they stay `PENDING`, and an admin can not approve them.
Approving a `SUSPENDED` provider reinstates it (the email must be verified too), and suspending a
`PENDING` one rejects it. The change is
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
| 409 `EMAIL_NOT_VERIFIED` | `approve` for a provider whose email is not verified yet (see Verify email)            |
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
| `targetType` | string  | all     | `PROVIDER`, `REPORT` or `CHAT_MESSAGE` (capitals); no value lists them all                                        |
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

- `action`: `PROVIDER_APPROVED`, `PROVIDER_SUSPENDED`, `REPORT_STATUS_CHANGED` or `CHAT_FLAG_REVIEWED`.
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

### List my bookings

`GET /api/bookings?status=PENDING&page=1&limit=20` (client or provider)

Returns only the caller's own bookings, latest `scheduledAt` first.

| Parameter | Type   | Required | Rule                          |
| --------- | ------ | -------- | ----------------------------- |
| `status`  | string | no       | One of the six statuses       |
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
| `REVIEW_RECEIVED`       | Provider        | The client posts a review       |
| `MESSAGE_RECEIVED`      | The other party | A chat message is sent          |
| `REPORT_STATUS_CHANGED` | Reporter        | An admin moves their report     |

The app builds the translated text from `type`. `title` and `body` are a French fallback. `data` is
`{ bookingId }`; for a report it is `{ reportId, bookingId }`, and `title` and `body` depend on the new
status (the admin's note is never in them).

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

## Categories

| Method | Path              | Who can call it   |
| ------ | ----------------- | ----------------- |
| `GET`  | `/api/categories` | Anyone (no login) |

### List the categories

`GET /api/categories` (no login)

Ordered by French name. `providerCount` is the number of providers listed for the category: the
same providers that `GET /api/providers?category={slug}` finds. Only `APPROVED` providers are listed
and counted: a `PENDING` or `SUSPENDED` provider is not (a provider is listed when it is approved and
has at least one service). The answer is cached for an hour (`Cache-Control: public, s-maxage=3600`), so a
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
  `PROVIDER_SUSPENDED`, `REPORT_STATUS_CHANGED`, `CHAT_FLAG_REVIEWED`), `targetType` (`PROVIDER`, `REPORT`,
  `CHAT_MESSAGE`), `targetId` (no foreign key), `note?`, `createdAt`; indexes on `createdAt` and on
  (`targetType`, `targetId`). It only adds a table. The routes come in the next steps of M21.
- `Report` (task I18, migration `add_reports`, to be reviewed by Rania) is a problem that the client or the provider of a
  booking reports about it: `id`, `reporterId` (relation to their `User`, `onDelete: Restrict`), `bookingId`
  (relation to `Booking`, `onDelete: Restrict`), `reason` (`NO_SHOW`, `QUALITY`, `PRICE`, `BEHAVIOUR`, `OTHER`),
  `description` (text), `status` (`OPEN`, `IN_REVIEW`, `RESOLVED`, `REJECTED`, default `OPEN`), `adminNote?`,
  `resolvedAt?`, `createdAt`, `updatedAt`;
  one open report per person and booking (checked by the route); indexes on (`reporterId`, `bookingId`), on
  (`status`, `createdAt`) and on `bookingId`. The migration only adds the table.

| Model          | Fields already in the schema                                                                                              | To add                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `Booking`      | `id`, `clientId`, `providerId`, `serviceId?`, `scheduledAt`, `address`, `description`, `status`, `createdAt`, `updatedAt` | `acceptedAt?`, `startedAt?`, `completedAt?`         |
| `Review`       | `id`, `bookingId` (unique), `clientId`, `providerId`, `rating`, `comment`, `createdAt`                                    | relation `photos`                                   |
| `ReviewPhoto`  | model does not exist                                                                                                      | `id`, `reviewId`, `data` (`MediumText`), `position` |
| `Notification` | `id`, `userId`, `type`, `title`, `body`, `data?` (JSON), `readAt?`, `createdAt`                                           | nothing                                             |

`BookingStatus` has the six values `PENDING`, `ACCEPTED`, `DECLINED`, `IN_PROGRESS`, `COMPLETED` and
`CANCELLED`.
