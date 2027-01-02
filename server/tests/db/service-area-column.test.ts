import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

// R15: the service area of a provider (docs/database.md, "Service area"). The migration only adds one
// nullable JSON column, and the schema declares it, so `prisma migrate` would see no difference.

const MIGRATIONS = new URL('../../prisma/migrations/', import.meta.url);
const folders = readdirSync(MIGRATIONS).filter((name) => /^\d{14}_/.test(name));
const folder = folders.find((name) => name.endsWith('_add_provider_service_area'));

const statements = (sql: string) =>
  sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .trim();

describe('the service area column', () => {
  // The latest migration of develop and of every open PR when this one was written (#171).
  const LATEST_BEFORE = '20270102110000';

  it('has a migration with a date of its own, after every migration that existed before it', () => {
    expect(folder).toBeDefined();
    const dates = folders.map((name) => name.slice(0, 14));
    expect(new Set(dates).size).toBe(dates.length);
    expect((folder ?? '').slice(0, 14) > LATEST_BEFORE).toBe(true);
  });

  it('only adds a nullable JSON column to provider_profiles', () => {
    const sql = readFileSync(new URL(`${folder}/migration.sql`, MIGRATIONS), 'utf8');
    expect(statements(sql)).toBe(
      'ALTER TABLE `provider_profiles` ADD COLUMN `serviceArea` JSON NULL;',
    );
  });

  it('is declared on the ProviderProfile model as optional JSON', () => {
    const schema = readFileSync(new URL('../../prisma/schema.prisma', import.meta.url), 'utf8');
    const start = schema.indexOf('model ProviderProfile {');
    const model = schema.slice(start, schema.indexOf('\n}', start));
    expect(model).toMatch(/\n\s+serviceArea\s+Json\?\n/);
  });
});
