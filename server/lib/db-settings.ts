import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { z } from 'zod';

// How the server connects to the database. Two optional settings, read from the environment:
//
//   DATABASE_SSL         unset or "false": no TLS (the default, as before)
//                        "true":           TLS, the certificate of the server is checked
//                        "no-verify":      TLS, the certificate is not checked (a self-signed certificate)
//   DATABASE_POOL_LIMIT  the most connections one server instance opens (a positive whole number).
//                        Unset: the default of the driver (10).
//
// When neither is set, DATABASE_URL is given to the driver as it is: nothing changes for the local
// database, the tests and CI. A bad value stops the server when it starts, with a message that names
// the setting and never prints the address of the database or any value. This file has no `@/` import
// because prisma/seed.ts (run by tsx) uses it too.

export type DatabaseSettings = Readonly<{
  ssl: 'off' | 'verify' | 'no-verify';
  poolLimit: number | null;
}>;

const MESSAGES = {
  DATABASE_SSL: 'DATABASE_SSL must be "true", "false" or "no-verify"',
  DATABASE_POOL_LIMIT: 'DATABASE_POOL_LIMIT must be a positive whole number (for example 3)',
} as const;

// An empty or blank value counts as not set (a variable created empty on a hosting dashboard).
function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
}

const schema = z.object({
  DATABASE_SSL: z.enum(['true', 'false', 'no-verify']).optional(),
  DATABASE_POOL_LIMIT: z
    .string()
    .regex(/^[1-9][0-9]*$/)
    .refine((value) => Number.isSafeInteger(Number(value)))
    .optional(),
});

export function readDatabaseSettings(
  env: Readonly<Record<string, string | undefined>> = process.env,
): DatabaseSettings {
  const parsed = schema.safeParse({
    DATABASE_SSL: clean(env.DATABASE_SSL),
    DATABASE_POOL_LIMIT: clean(env.DATABASE_POOL_LIMIT),
  });
  if (!parsed.success) {
    const names = new Set(parsed.error.issues.map((issue) => String(issue.path[0])));
    const problems = [...names].map((name) => MESSAGES[name as keyof typeof MESSAGES] ?? name);
    throw new Error(`Invalid database settings: ${problems.join('; ')}`);
  }
  const { DATABASE_SSL: ssl, DATABASE_POOL_LIMIT: limit } = parsed.data;
  let mode: DatabaseSettings['ssl'] = 'off';
  if (ssl === 'true') mode = 'verify';
  else if (ssl === 'no-verify') mode = 'no-verify';
  return { ssl: mode, poolLimit: limit === undefined ? null : Number(limit) };
}

type AdapterInput = ConstructorParameters<typeof PrismaMariaDb>[0];

// What is given to the MariaDB driver: the address itself when no setting is on, otherwise the parts
// of the address plus the settings (the driver only takes `ssl` and the pool size in this form).
// Query parameters of DATABASE_URL are not read in that second form.
export function adapterInput(url: string, settings: DatabaseSettings): AdapterInput {
  if (settings.ssl === 'off' && settings.poolLimit === null) return url;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      'DATABASE_URL is not a valid address (expected mysql://user:password@host:port/database)',
    );
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  if (parsed.hostname === '' || database === '') {
    throw new Error(
      'DATABASE_URL is not a valid address (expected mysql://user:password@host:port/database)',
    );
  }
  return {
    host: parsed.hostname,
    port: parsed.port === '' ? 3306 : Number(parsed.port),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database,
    ...(settings.ssl === 'off' ? {} : { ssl: { rejectUnauthorized: settings.ssl === 'verify' } }),
    ...(settings.poolLimit === null ? {} : { connectionLimit: settings.poolLimit }),
  };
}

// The adapter of the Prisma client, with the settings of the environment.
export function createDatabaseAdapter(
  url: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): PrismaMariaDb {
  return new PrismaMariaDb(adapterInput(url, readDatabaseSettings(env)));
}
