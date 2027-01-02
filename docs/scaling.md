# Scaling plan (M32)

What happens when ProxiService has 10 times and 100 times more users, what breaks first, what we measured, and
who does what. The numbers marked "measured" come from `scripts/load-test.mjs` on one laptop (below); the
rest is read from the code and says so.

## What 10 times and 100 times mean here

The demo and the first users are about **10 people at the same time** (x1). x10 is 100 at the same time, x100
is 1,000. "At the same time" means a person who calls the API every second or so: search, a provider page, a
login, a chat message. The load test measured x1 and x10 on a laptop; **x100 was not measured** (one laptop
cannot make it, see "Load test"), it is reasoned from the code.

## What breaks first

In this order. Each point says what is true today, what happens at x10 and x100, and the fix.

### 1. The search runs in memory (Rania, R32)

`searchProviders` (`server/lib/search/query.ts`) asks the database for **every provider that matches the
category or the area**, with its services and categories, then filters by distance, sorts and cuts the page
**in JavaScript**. With 2,001 providers a single search is fast (measured alone: 43 ms for a category, 57 ms
with a position), but its cost grows with the number of providers, and it is paid on every request.

- **x10:** with 100 users the average search took 1.7 s on the laptop (see the table): the server's processor is
  busy copying and sorting rows. With 10 times more providers (20,000) the same search loads 10 times more rows.
- **x100:** one search would move tens of thousands of rows through the memory of a function. It is the first
  thing that stops scaling.
- **Fix (R32):** do the filtering, the sort and the page in SQL (`WHERE`, `ORDER BY`, `LIMIT`), with indexes that
  match the filters: `provider_profiles(status, delegation)`, the join table of the categories, and for the text
  search a prefix or a `FULLTEXT` index (`LIKE '%word%'` can not use an index). Today there are indexes on
  `(latitude, longitude)`, `delegation` and `status` only. Cache the answer of a search without a position for
  a minute (the list of a category changes slowly).

### 2. Database connections on Vercel (Malek, M32)

Each instance of a Vercel function keeps its own pool of connections. **Measured on 23 Dec:** the pool of
`@prisma/adapter-mariadb` has **10 connections per process by default**, and `?connectionLimit=3` at the end of
`DATABASE_URL` sets it (checked with 30 slow queries at once: 10 connections open, then 3). Vercel starts a new
instance whenever the existing ones are busy, so the number of connections is **10 x the number of instances**.

- **x10:** 10 instances open 100 connections. A small hosted MariaDB often allows fewer than that: requests then
  fail with "too many connections".
- **x100:** more than 1,000 connections: no small database accepts that.
- **Fix:** put `connectionLimit` in `DATABASE_URL` (see `docs/deployment.md`, "Connections"), so that
  `connectionLimit x maximum number of instances` stays under the limit of the database plan, and limit the
  instances if the plan is small. Later, a connection pooler in front of the database, or a plan with more
  connections.

### 3. The AI quotas (Malek, M32)

The chatbot asks Gemini, then Groq, then answers by keywords (`docs/chatbot.md`). Both providers are on a free
plan. Groq's limit **measured on 18 Dec** is 7,000 input tokens per minute, so about 4 requests per minute
(after the shorter prompt of 22 Dec). The limit of Gemini is **not measured here**: read it in Google AI Studio.

- **x10 and x100:** a few active users use the whole quota of both providers. Nothing fails: the client gets the
  keyword answer, which is less good. What changes is the **share of clients who get the good answer**, which
  falls towards zero.
- **Done in this PR:** the rate limit per user (20 messages per 10 minutes) is now shared between the instances
  (counters in the database), so a user can not use 20 x the number of instances.
- **Fix:** a global counter (messages per minute for the whole app) to stop asking a provider that is certainly
  out of quota, a paid plan when the free one is not enough, and a short cache for the most common questions.
  `docs/chatbot.md` explains what the client sees.

### 4. The login uses the processor (Imen, I13)

A login checks a password with bcrypt, on purpose slow. **Measured:** 216 ms on average with 10 users and 1.7 s
with 100. There is no limit on login yet, so one person (or a script) can fill the processor of the server and
try passwords without being stopped.

- **Fix (I13):** a limit on login per e-mail and per address, with the shared limiter of this PR
  (`rateLimit('login:<email>', ...)`), and a limit on the number of failed attempts. The limiter was written to be
  reused: the key says who and what.

### 5. The size of the photos (Malek, M32)

Photos go through the API and are stored in Vercel Blob (`server/lib/storage.ts`). A phone sends the photo as it
is taken, often 3 to 8 MB. A serverless function accepts a request body of only a few MB (about 4.5 MB on Vercel:
check the current limit of the plan), so a large photo can be refused before our code runs, and every photo
costs storage and bandwidth when the app loads it.

- **x10 and x100:** storage and bandwidth grow with the number of reviews, job photos and portfolio posts.
- **Fix:** shrink the photo **on the phone** before sending it (maximum 1600 px on the long side, JPEG quality
  about 0.7: usually 200 to 400 KB). That needs `expo-image-manipulator`, a package: ask first. Show a smaller
  version in lists (an image resizing service of the host, or a second file of 400 px stored at upload).

### 6. No backups (Malek, M32)

There is no backup of the production database yet. A deleted table, a bad migration or a lost database is a lost
app. This is not a scaling problem, but it becomes serious as soon as real clients use the app.
`docs/deployment.md` ("Backups") says what to set up and how to test one restore.

### 7. Smaller points

- **The rate limit now writes to the database:** a limited call costs 3 small queries on `rate_limit_hits`. At
  x100 on the chat route that is a few hundred rows per minute: the index `(key, at)` and the cleaning of old
  rows keep it cheap. If it ever matters, move the counters to Redis without changing the callers.
- **Several instances and `next start`:** all the numbers above are for one process. On Vercel each instance is a
  separate process, so the CPU does not saturate the way it does on one laptop, but the database does (point 2).

## Load test

`scripts/load-test.mjs` (plain Node, no package). The users repeat, with a pause of about 250 ms like a person:
search without a position (30%), search with a position and a radius (25%), a provider page (20%), a login
(10%) and a chatbot message (15%, **keyword fallback only**: the server runs with `LLM_API_KEY` and
`GROQ_API_KEY` empty, so no real key and no real model). It prints, for each route, the number of calls, the
average time, the p95 and p99 (95% and 99% of the calls are faster than this) and the errors. A `429` is counted
apart: it is the rate limit working. It refuses any server that is not on localhost unless `--allow-remote`.

```bash
# 1. a test database filled with 2,000 providers and 300 clients (only proxiservice_review_test is accepted)
cd server
npm run test:db:migrate
npm run seed:load-test

# 2. the server built and started on that database, AI keys empty (PowerShell: use $env:NAME="...")
npm run build
set -a; . ./.env.test; set +a
LLM_API_KEY="" LLM_MODEL="" GROQ_API_KEY="" GROQ_MODEL="" npx next start -p 3010

# 3. the test: 10 users for 30 seconds (after 3 seconds of warm-up that are not counted)
node ../scripts/load-test.mjs --base http://localhost:3010 --users 10 --duration 30
```

### Results (23 Dec 2026, Malek's laptop)

One laptop does everything: the server (`next start`, a **single Node process**), MariaDB of XAMPP and the load
program. The numbers are good to compare runs, not to promise a speed on Vercel. 2,001 providers, 30 seconds of
measure, 0 errors and 0 limited calls in every run.

| Users at once | Calls | Calls per second | Average (all routes) |      p95 |      p99 | Slowest route (average) |
| ------------: | ----: | ---------------: | -------------------: | -------: | -------: | ----------------------- |
|            10 |   792 |             26.4 |               128 ms |   331 ms |   436 ms | login, 216 ms           |
|            50 | 1,162 |             38.7 |             1,077 ms | 2,204 ms | 2,759 ms | chatbot, 1,989 ms       |
|           100 | 1,206 |             40.2 |             2,422 ms | 5,148 ms | 5,618 ms | chatbot, 4,521 ms       |

Per route, at 10 and at 100 users (average / p95 / p99):

| Route             | 10 users           | 100 users                |
| ----------------- | ------------------ | ------------------------ |
| search            | 107 / 274 / 341 ms | 1,735 / 2,241 / 2,341 ms |
| search (position) | 143 / 297 / 348 ms | 1,760 / 2,160 / 2,354 ms |
| provider page     | 68 / 253 / 360 ms  | 2,869 / 3,405 / 3,571 ms |
| login             | 216 / 379 / 416 ms | 1,727 / 2,174 / 2,242 ms |
| chatbot           | 160 / 446 / 479 ms | 4,521 / 5,695 / 6,197 ms |

What it says:

- **Nothing failed:** no error and no timeout, even at 100 users. The app slows down before it breaks.
- **The server saturates at about 40 calls per second** on this laptop: from 50 to 100 users the calls per
  second stay flat (38.7, then 40.2) and the waiting time doubles. More users only make the queue longer.
- **The chatbot is the slowest route** (4.5 s at 100 users, with the keyword fallback): it writes the
  conversation and the messages, searches providers and writes the rate limit rows: several queries for each message.
- **At 10 users everything answers in under half a second** (p99 480 ms): x1 is comfortable.
- **Not measured:** x100 (1,000 users), a real host, the real AI providers, and the photos.

## Who does what

| Owner       | Task                                                                                                                                                                                     |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Malek (M32) | Shared rate limit (done), load test (done), this document, connection limit and backups in `docs/deployment.md`, photo shrinking (ask for the package), global counter for the AI quotas |
| Rania (R32) | Search in SQL (filter, sort and page in the database), the indexes of point 1, review of the migration `add_rate_limit_hits`                                                             |
| Imen (I13)  | Limits on login (per e-mail and per address) with `rateLimit` from `lib/rate-limit.ts`                                                                                                   |

Run the load test again after R32 and after I13: the numbers of the table are the ones to beat.
