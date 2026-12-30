# DigiMart database operations

## Local setup

1. Create a PostgreSQL 15+ database for development.
2. Copy `backend/.env.example` to `backend/.env`.
3. Set `DATABASE_URL` to the development database.
4. Set `JWT_SECRET` to a secret with at least 32 characters.
5. Run `npm run contract:emit`.
6. Run `npx prisma db migrate`.

## Test database

Use only an isolated local database:

```text
postgresql://postgres:password@localhost:5432/digimart_phase1_test
```

Before running integration tests, point `DATABASE_URL` at this isolated local database. The test suites verify the loopback host and database name and refuse to run against any other database.

Apply the migration graph to the test database:

```powershell
npx prisma db migrate --db "$env:DATABASE_URL" --no-advance-ref --no-interactive
```

## Backup and restore

Back up before production schema changes:

```powershell
pg_dump --format=custom --file=digimart-backup.dump "$env:DATABASE_URL"
```

Restore to an explicitly approved empty or isolated target:

```powershell
pg_restore --clean --if-exists --dbname="$env:DATABASE_URL" digimart-backup.dump
```

Never reset or drop a database through an application command. Production restore and destructive database operations require explicit authorization.
