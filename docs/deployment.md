# Deployment: the database (M32)

This file holds the database part of the deployment: connections, backups and a restore test. The steps to put
the server on Vercel and the app on EAS Update are in the pull request #139 (`docs/deployment.md` of the branch
`chore/deployment-prep`). **Both pull requests add this file**: whoever merges second keeps both texts (the
sections of #139 first, then these ones).

## 1. Connections: the size of the pool

Each instance of a Vercel function opens its own pool of connections to the database, and Vercel starts as many
instances as it needs. **Measured on 23 Dec 2026** with `@prisma/adapter-mariadb` and a local MariaDB (30 slow
queries sent at once):

| `DATABASE_URL`                                     | Connections open at the same time |
| -------------------------------------------------- | --------------------------------: |
| `mysql://user:pass@host:3306/db`                   |                                10 |
| `mysql://user:pass@host:3306/db?connectionLimit=3` |                                 3 |

So by default **one instance can hold 10 connections**, and 20 instances 200. The rule:

```
connectionLimit  x  maximum number of instances at the same time  <=  connections allowed by the database plan
```

1. Find the **maximum number of connections** of the database plan (the provider's page or `SHOW VARIABLES LIKE
'max_connections'`) and keep about 20% for you (migrations, a backup, a console).
2. Choose the maximum number of instances. Vercel does not limit them by default: on a small plan, limit the
   concurrency of the function in the Vercel project settings, or accept that requests wait for a free
   connection (they wait, they do not fail, as long as the pool is not empty for longer than its timeout).
3. Put `connectionLimit` at the end of the `DATABASE_URL` of **Production** and **Preview** in Vercel. A first
   value that is safe on a small plan: `?connectionLimit=3` with a plan that allows at least 60 connections
   (20 instances). With a plan of 25 connections, use `?connectionLimit=1` and keep the instances low.
4. If requests fail with "too many connections" or "pool timeout", this number or the plan is too small:
   look at the instances first (the dashboard of Vercel), then lower `connectionLimit` or take a bigger plan.
   Do not raise `connectionLimit` to "fix" it: more connections per instance makes it worse.
5. In development and in the tests there is one process, the default of 10 is fine.

The code does not change: `server/lib/prisma.ts` creates the client from `DATABASE_URL`, so the option is read
from the URL. A password with `@`, `#` or `%` must still be URL-encoded; the options go after the `?`.

## 2. Backups: every day, automatic

**The host is not chosen yet** (nothing in the repository names one). Choose it with this checklist, and write
its name in the table below once it is done. A managed MariaDB or MySQL service is the easiest, because the
backup is a setting and not a script.

| What to check at the host                                          | Why                                                                  |
| ------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Backups run **every day, automatically**, with nothing to schedule | The only backup that exists is the one nobody has to remember        |
| It keeps **at least 7 daily backups**                              | A mistake found on Monday needs Friday's copy                        |
| Backups are stored **outside the database server**                 | A lost server must not take its backups with it                      |
| A restore creates a **new database** (it does not overwrite)       | You can check a backup without touching production                   |
| Point-in-time recovery, if the plan has it                         | Restores to the minute before a bad migration; a bonus, not required |
| A free plan often has **no backup at all**                         | Read the plan: this is the usual trap                                |

| Decision          | Value                                   |
| ----------------- | --------------------------------------- |
| Chosen host       | _to fill when chosen_                   |
| Plan and price    | _to fill_                               |
| Backup frequency  | daily (target); the real one: _to fill_ |
| Retention         | 7 days minimum; the real one: _to fill_ |
| Last restore test | _date, who, result (see section 3)_     |

**If the host has no automatic backup**, make your own: a `mysqldump` every day, kept outside the server.

```bash
mysqldump --single-transaction --routines --default-character-set=utf8mb4 \
  -h HOST -u USER -p DATABASE | gzip > proxiservice-$(date +%F).sql.gz
```

Run it from a scheduled job (a GitHub Actions workflow with `schedule`, or the host's cron), upload the file to a
**private** storage (not the repository, not a public bucket: the dump holds names, e-mails, phone numbers and
messages), and delete the ones older than 14 days. A dump is personal data: treat it like the database itself.

Backups do **not** cover the photos: they are in Vercel Blob (`server/lib/storage.ts`), not in the database.
Ask Vercel what it keeps, or accept that a photo lost is a photo lost (the database keeps only its address).

## 3. The restore test

A backup that was never restored is a guess. Do this **once now, and after every change of host or plan** (and
write the date in the table above).

1. Take the latest backup of the host (or run the `mysqldump` above).
2. Restore it into a **new, empty database**, never into the production one:

   ```bash
   mysql -u root -e "CREATE DATABASE proxiservice_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   mysql -u root --default-character-set=utf8mb4 proxiservice_restore < proxiservice-2026-12-23.sql
   ```

   With a managed host, use its "restore to a new database" button and note how long it took.

3. Compare the counts with production (they should be the same, or a little lower for a backup of last night):

   ```sql
   SELECT (SELECT COUNT(*) FROM users) users, (SELECT COUNT(*) FROM provider_profiles) profiles,
          (SELECT COUNT(*) FROM bookings) bookings, (SELECT COUNT(*) FROM reviews) reviews;
   ```

4. Start the server against the restored database (`DATABASE_URL` of the restored one, on your PC) and check that
   you can log in and that a provider page opens. The `_prisma_migrations` table is in the dump, so
   `prisma migrate status` must say the database is up to date.
5. Delete the restored database (`DROP DATABASE proxiservice_restore;`), and write the result and the time it
   took in the table above.

**Done on 23 Dec 2026** (the procedure on the test database `proxiservice_review_test` of the laptop, filled
with 2,000 providers: 2,302 users, 2,001 provider profiles, 4,997 services, 1,078 chat messages): the dump took
0.5 s and is 2.2 MB; the database was dropped, created again and restored in 1.7 s; the counts of all five
tables were the same before and after. This proves the commands and the dump options (`--single-transaction`
keeps the dump consistent while the app writes, `utf8mb4` keeps the Arabic text), **not** the backup of a real
host: that one still has to be done when the host is chosen.
