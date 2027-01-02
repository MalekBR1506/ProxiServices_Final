# Resets the database of the end-to-end tests: drops it, creates it again, applies the migrations and
# adds the demo data. Run it from the repo root before a full run:   .\e2e\reset-db.ps1
#
# It only touches a database whose name ends with "_e2e" (default: proxiservice_e2e), never the
# database you develop with. The API must run on the same database (see e2e/README.md).
param(
  [string]$Database = 'proxiservice_e2e',
  [string]$MysqlBin = 'C:\xampp\mysql\bin\mysql.exe'
)

# Prisma writes its progress on stderr: only the exit codes (checked below) tell if a step failed.
$ErrorActionPreference = 'Continue'

if ($Database -notmatch '^[A-Za-z0-9_]+_e2e$') {
  throw "The database name must end with _e2e (got '$Database'): this script deletes it."
}

# unicode_ci like the real database, otherwise the tests do not see the same sorting as the app.
& $MysqlBin -u root -e "DROP DATABASE IF EXISTS $Database; CREATE DATABASE $Database CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
if ($LASTEXITCODE -ne 0) { throw 'Could not recreate the database: is MySQL (XAMPP) running?' }

$env:DATABASE_URL = "mysql://root:@localhost:3306/$Database"
Push-Location (Join-Path $PSScriptRoot '..\server')
try {
  npx prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { throw 'The migrations failed.' }
  npx prisma db seed
  if ($LASTEXITCODE -ne 0) { throw 'The seed failed.' }
} finally {
  Pop-Location
}

Write-Host "Database $Database is reset with the demo data."
