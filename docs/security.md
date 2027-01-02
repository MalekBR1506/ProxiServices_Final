# Security of the routes that change data

Every route that changes data (`POST`, `PUT`, `PATCH`, `DELETE`) checks three things, on the server,
with the token of the request (never with a value from the body or the URL):

1. **Login:** `requireRole(request, ...)` or `requireUser(request)` is the first thing the handler
   does (`server/lib/auth/guards.ts`). No token, a bad token, or a suspended provider: `401`.
2. **Role:** the role is read from the database on every request. The wrong role: `403`.
3. **Ownership:** the owner is written in the database query itself (`where: { id, clientId: user.id }`,
   `ownBookings(user)`, `providerId` of the caller's own profile...). A resource that belongs to
   someone else is answered exactly like one that does not exist: `404`, so nothing is revealed.

The test `server/tests/security/mutating-routes.test.ts` reads every `route.ts` and fails when a
handler that changes data does not start with the login check, or when this table and the routes
disagree. **A new route that changes data must be added here in the same pull request.**

The only public routes that change data are the login and the register: they have no token yet (they
are protected by their own rules: a password check, and the fact that nobody can register as `ADMIN`.
A rate limit on the login and the register is planned (not done yet)).

## Table

| Route                                   | Login | Role               | Ownership check (where it is enforced)                                                       |
| --------------------------------------- | ----- | ------------------ | -------------------------------------------------------------------------------------------- |
| `POST /api/auth/login`                  | no    | public             | none: it checks the password, and a suspended provider is refused                            |
| `POST /api/auth/register`               | no    | public             | none: the role is `CLIENT` or `PROVIDER`, never `ADMIN`                                      |
| `DELETE /api/account`                   | yes   | CLIENT, PROVIDER   | the caller's own account (`user.id` of the token)                                            |
| `POST /api/bookings`                    | yes   | CLIENT             | `clientId` is the caller; the service must belong to the chosen provider                     |
| `PATCH /api/bookings/[id]/status`       | yes   | CLIENT, PROVIDER   | `ownBookings(user)` in `lib/booking/status.ts`; the role decides which status                |
| `POST /api/bookings/[id]/messages`      | yes   | CLIENT, PROVIDER   | `ownBookings(user)` in `lib/chat/create.ts`; the sender is the caller                        |
| `POST /api/bookings/[id]/messages/read` | yes   | CLIENT, PROVIDER   | `ownBookings(user)` in `lib/chat/read.ts`; only the messages of the other party              |
| `POST /api/bookings/[id]/review`        | yes   | CLIENT             | `{ id, clientId: user.id }` in `lib/review/create.ts`                                        |
| `PUT /api/favourites/[providerId]`      | yes   | CLIENT             | the favourite is `{ userId: caller, providerId }`                                            |
| `DELETE /api/favourites/[providerId]`   | yes   | CLIENT             | `deleteMany({ userId: caller, providerId })`                                                 |
| `PATCH /api/notifications/[id]/read`    | yes   | any logged-in user | `{ id, userId }` in `lib/notification/read.ts`                                               |
| `POST /api/notifications/read-all`      | yes   | any logged-in user | `{ userId }` in `lib/notification/read.ts`                                                   |
| `PUT /api/provider/availability`        | yes   | PROVIDER           | the profile found with the caller's `userId`                                                 |
| `PUT /api/provider/profile`             | yes   | PROVIDER           | the profile found with the caller's `userId`; `userId` and `status` can not be written       |
| `POST /api/provider/services`           | yes   | PROVIDER           | `providerId` is the caller's own profile                                                     |
| `PUT /api/provider/services/[id]`       | yes   | PROVIDER           | `{ id, providerId: own profile }` in `lib/providers/service.ts`                              |
| `DELETE /api/provider/services/[id]`    | yes   | PROVIDER           | `{ id, providerId: own profile }`, repeated in the delete                                    |
| `POST /api/provider/time-off`           | yes   | PROVIDER           | `providerId` is the caller's own profile                                                     |
| `DELETE /api/provider/time-off/[id]`    | yes   | PROVIDER           | `{ id, providerId: own profile }`, repeated in the delete                                    |
| `POST /api/chat`                        | yes   | any logged-in user | `ownsConversation(userId, id)` in `lib/chatbot/conversations.ts`; 20 messages per 10 minutes |
| `PATCH /api/me/notification-settings`   | yes   | any logged-in user | only the caller's own user row (`user.id` of the token)                                      |
| `POST /api/reports`                     | yes   | CLIENT, PROVIDER   | `ownBookings(user)` in `lib/reports/create.ts`; the reporter is the caller                   |
| `PATCH /api/admin/providers/[id]`       | yes   | ADMIN              | admin only: an admin may act on any provider, and the action is logged                       |
| `PATCH /api/admin/reports/[id]`         | yes   | ADMIN              | admin only: an admin may act on any report, and the action is logged                         |
