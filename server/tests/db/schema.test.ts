import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { ProviderStatus, Role, VerificationPurpose } from '../../app/generated/prisma/client';
import { registerSchema } from '../../lib/validation/auth';

// The things of the database that the code relies on and that a migration must not break by accident.
// (The tests read files and the generated client: no database is needed.)

describe('the enums of the schema', () => {
  it('Role has the three roles', () => {
    expect(Object.values(Role)).toEqual(['CLIENT', 'PROVIDER', 'ADMIN']);
  });

  it('ProviderStatus has the three states of the validation of a provider', () => {
    expect(Object.values(ProviderStatus)).toEqual(['PENDING', 'APPROVED', 'SUSPENDED']);
  });
});

describe('the purposes of a verification code', () => {
  it('are the reset of a password and the verification of an email, and nothing else', () => {
    expect(Object.values(VerificationPurpose)).toEqual(['PASSWORD_RESET', 'EMAIL_VERIFY']);
  });
});

describe('nobody can register as an admin', () => {
  const body = {
    name: 'Test User',
    email: 'test@proxiservice.tn',
    phone: '+21622123456',
    password: 'Demo1234',
  };

  it.each(['CLIENT', 'PROVIDER'])('accepts %s', (role) => {
    expect(registerSchema.safeParse({ ...body, role }).success).toBe(true);
  });

  it('refuses ADMIN', () => {
    const result = registerSchema.safeParse({ ...body, role: 'ADMIN' });

    expect(result.success).toBe(false);
  });
});

describe('the migration admin_role_provider_status', () => {
  const folder = readdirSync(new URL('../../prisma/migrations/', import.meta.url)).find((name) =>
    name.endsWith('_admin_role_provider_status'),
  );
  const sql = folder
    ? readFileSync(
        new URL(`../../prisma/migrations/${folder}/migration.sql`, import.meta.url),
        'utf8',
      )
    : '';

  it('exists', () => {
    expect(folder).toBeDefined();
  });

  it('adds the status column, PENDING by default', () => {
    expect(sql).toMatch(
      /ADD COLUMN `status` ENUM\('PENDING', 'APPROVED', 'SUSPENDED'\) NOT NULL DEFAULT 'PENDING'/,
    );
  });

  it('adds ADMIN to the roles', () => {
    expect(sql).toMatch(/MODIFY `role` ENUM\('CLIENT', 'PROVIDER', 'ADMIN'\)/);
  });

  it('makes every existing provider APPROVED, after the column is added (they must not disappear)', () => {
    const addColumn = sql.indexOf('ADD COLUMN `status`');
    const approveAll = sql.search(/UPDATE `provider_profiles` SET `status` = 'APPROVED';/);

    expect(addColumn).toBeGreaterThanOrEqual(0);
    expect(approveAll).toBeGreaterThan(addColumn);
  });

  it('does not approve anything with a condition: it is one UPDATE for all the existing rows', () => {
    const updates = sql.match(/UPDATE `provider_profiles`[^;]*;/g) ?? [];

    expect(updates).toEqual(["UPDATE `provider_profiles` SET `status` = 'APPROVED';"]);
  });
});

describe('the migration verification_codes_password_changed_at', () => {
  const folder = readdirSync(new URL('../../prisma/migrations/', import.meta.url)).find((name) =>
    name.endsWith('_verification_codes_password_changed_at'),
  );
  const sql = folder
    ? readFileSync(
        new URL(`../../prisma/migrations/${folder}/migration.sql`, import.meta.url),
        'utf8',
      )
    : '';

  it('exists', () => {
    expect(folder).toBeDefined();
  });

  it('adds the two dates to users, empty by default', () => {
    expect(sql).toMatch(/ADD COLUMN `emailVerifiedAt` DATETIME\(3\) NULL/);
    expect(sql).toMatch(/ADD COLUMN `passwordChangedAt` DATETIME\(3\) NULL/);
  });

  it('creates the table of the codes: a hash (never the code), an expiry, a counter of attempts, a use date', () => {
    expect(sql).toMatch(/CREATE TABLE `verification_codes`/);
    for (const column of ['codeHash', 'expiresAt', 'attempts', 'usedAt', 'purpose']) {
      expect(sql).toContain(`\`${column}\``);
    }
    expect(sql).toMatch(/`attempts` INTEGER NOT NULL DEFAULT 0/);
    expect(sql).not.toMatch(/`code` /);
  });

  it('indexes the codes by user and purpose, and deletes them with their user', () => {
    expect(sql).toMatch(/INDEX `verification_codes_userId_purpose_idx`\(`userId`, `purpose`\)/);
    expect(sql).toMatch(/REFERENCES `users`\(`id`\) ON DELETE CASCADE/);
  });

  it('verifies every existing user, after the column is added (they must keep being able to log in)', () => {
    const addColumn = sql.indexOf('ADD COLUMN `emailVerifiedAt`');
    const verifyAll = sql.search(/UPDATE `users` SET `emailVerifiedAt` = CURRENT_TIMESTAMP\(3\);/);

    expect(addColumn).toBeGreaterThanOrEqual(0);
    expect(verifyAll).toBeGreaterThan(addColumn);
  });

  it('does it with one UPDATE for all the existing rows, and never touches passwordChangedAt', () => {
    const updates = sql.match(/UPDATE `users`[^;]*;/g) ?? [];

    expect(updates).toEqual(['UPDATE `users` SET `emailVerifiedAt` = CURRENT_TIMESTAMP(3);']);
    expect(updates.join('')).not.toContain('passwordChangedAt');
  });
});

describe('the seed', () => {
  const seed = readFileSync(new URL('../../prisma/seed.ts', import.meta.url), 'utf8');

  it('verifies the email of every seeded user: 3 demo accounts and the sample providers', () => {
    // Four upserts (client, admin, provider, sample providers), each in the update and in the create.
    expect(seed.match(/emailVerifiedAt: EMAIL_VERIFIED_AT/g)).toHaveLength(8);
    expect(seed.match(/prisma\.user\.upsert/g)).toHaveLength(4);
  });

  it('approves the demo provider and the sample providers (otherwise they would not be listed)', () => {
    // One status in the demo profile and one in the sample profile.
    expect(seed.match(/status: ProviderStatus\.APPROVED/g)).toHaveLength(2);
  });

  it('creates the demo admin admin@proxiservice.tn with the role ADMIN (and no provider profile)', () => {
    const block = seed.slice(
      seed.indexOf("where: { email: 'admin@proxiservice.tn' }"),
      seed.indexOf("where: { email: 'provider@proxiservice.tn' }"),
    );

    expect(block).toContain("email: 'admin@proxiservice.tn'");
    expect(block.match(/role: Role\.ADMIN/g)).toHaveLength(2); // in the update and in the create
    expect(block).toContain('passwordHash,'); // the same demo hash as the other accounts
    expect(block).not.toContain('providerProfile');
  });
});
