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

6. Fill the database with demo data (after task R2):

   ```bash
   npx prisma db seed
   ```

7. Start the API: see [Run the server](../README.md#run-the-server) for `npx next dev -H 0.0.0.0`.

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
