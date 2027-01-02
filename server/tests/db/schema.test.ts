import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  AdminActionType,
  AdminTargetType,
  ProviderStatus,
  Role,
  VerificationPurpose,
} from '../../app/generated/prisma/client';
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

  it('AdminActionType has the four actions of the admin log', () => {
    expect(Object.values(AdminActionType)).toEqual([
      'PROVIDER_APPROVED',
      'PROVIDER_SUSPENDED',
      'REPORT_STATUS_CHANGED',
      'CHAT_FLAG_REVIEWED',
    ]);
  });

  it('AdminTargetType has the three things an admin can act on', () => {
    expect(Object.values(AdminTargetType)).toEqual(['PROVIDER', 'REPORT', 'CHAT_MESSAGE']);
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

describe('the migration add_admin_action_log', () => {
  const folder = readdirSync(new URL('../../prisma/migrations/', import.meta.url)).find((name) =>
    name.endsWith('_add_admin_action_log'),
  );
  const sql = folder
    ? readFileSync(
        new URL(`../../prisma/migrations/${folder}/migration.sql`, import.meta.url),
        'utf8',
      )
    : '';
  const schema = readFileSync(new URL('../../prisma/schema.prisma', import.meta.url), 'utf8');

  it('exists', () => {
    expect(folder).toBeDefined();
  });

  it('creates the table admin_actions with the fields of the log', () => {
    expect(sql).toMatch(/CREATE TABLE `admin_actions`/);
    for (const column of [
      'id',
      'adminId',
      'action',
      'targetType',
      'targetId',
      'note',
      'createdAt',
    ]) {
      expect(sql, column).toContain('`' + column + '`');
    }
    expect(sql).toMatch(
      /`action` ENUM\('PROVIDER_APPROVED', 'PROVIDER_SUSPENDED', 'REPORT_STATUS_CHANGED', 'CHAT_FLAG_REVIEWED'\) NOT NULL/,
    );
    expect(sql).toMatch(/`targetType` ENUM\('PROVIDER', 'REPORT', 'CHAT_MESSAGE'\) NOT NULL/);
    expect(sql).toMatch(/`note` TEXT NULL/);
  });

  it('has an index on createdAt and one on (targetType, targetId)', () => {
    expect(sql).toMatch(/INDEX `admin_actions_createdAt_idx`\(`createdAt`\)/);
    expect(sql).toMatch(
      /INDEX `admin_actions_targetType_targetId_idx`\(`targetType`, `targetId`\)/,
    );
  });

  it('keeps the admin: the foreign key is RESTRICT, so an admin with a log can not be deleted', () => {
    expect(sql).toMatch(/FOREIGN KEY \(`adminId`\) REFERENCES `users`\(`id`\) ON DELETE RESTRICT/);
    expect(schema).toMatch(
      /admin\s+User\s+@relation\(fields: \[adminId\], references: \[id\], onDelete: Restrict\)/,
    );
  });

  it('has no foreign key on targetId: the log stays readable when its target is deleted', () => {
    expect(sql.match(/FOREIGN KEY/g)).toHaveLength(1);
  });

  it('changes no existing data and no existing table', () => {
    // Two statements, both on the new table: the CREATE TABLE and the foreign key to users.
    const statements = sql
      .replace(/^--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter((statement) => statement !== '');

    expect(statements).toHaveLength(2);
    expect(statements[0]).toMatch(/^CREATE TABLE `admin_actions`/);
    expect(statements[1]).toMatch(/^ALTER TABLE `admin_actions` ADD CONSTRAINT/);
    expect(sql).not.toMatch(/\b(INSERT|TRUNCATE|DROP|RENAME)\b|^UPDATE |^DELETE /im);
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

describe('the migration of the reports (I18)', () => {
  const folder = readdirSync(new URL('../../prisma/migrations/', import.meta.url)).find((name) =>
    name.endsWith('_add_reports'),
  );
  const sql = folder
    ? readFileSync(
        new URL(`../../prisma/migrations/${folder}/migration.sql`, import.meta.url),
        'utf8',
      )
    : '';
  const schema = readFileSync(new URL('../../prisma/schema.prisma', import.meta.url), 'utf8');

  it('exists', () => {
    expect(folder).toBeDefined();
  });

  it('creates the table reports with the reason and the status as enums', () => {
    expect(sql).toMatch(/CREATE TABLE `reports`/);
    for (const column of [
      'id',
      'reporterId',
      'bookingId',
      'reason',
      'description',
      'status',
      'adminNote',
      'resolvedAt',
      'createdAt',
      'updatedAt',
    ]) {
      expect(sql, column).toContain('`' + column + '`');
    }
    expect(sql).toMatch(/`adminNote` TEXT NULL/);
    expect(sql).toMatch(/`resolvedAt` DATETIME\(3\) NULL/);
    expect(sql).toMatch(
      /`reason` ENUM\('NO_SHOW', 'QUALITY', 'PRICE', 'BEHAVIOUR', 'OTHER'\) NOT NULL/,
    );
    expect(sql).toMatch(
      /`status` ENUM\('OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED'\) NOT NULL DEFAULT 'OPEN'/,
    );
    expect(sql).toMatch(/`description` TEXT NOT NULL/);
  });

  // One OPEN report per person and booking is checked by the route, so a closed one can be followed
  // by a new one: the index is not unique.
  it('indexes the reporter and the booking without a unique rule', () => {
    expect(sql).toMatch(/INDEX `reports_reporterId_bookingId_idx`\(`reporterId`, `bookingId`\)/);
    expect(sql).not.toContain('UNIQUE INDEX');
  });

  it('keeps the author and the booking: both foreign keys are RESTRICT', () => {
    expect(sql).toMatch(
      /FOREIGN KEY \(`reporterId`\) REFERENCES `users`\(`id`\) ON DELETE RESTRICT/,
    );
    expect(sql).toMatch(
      /FOREIGN KEY \(`bookingId`\) REFERENCES `bookings`\(`id`\) ON DELETE RESTRICT/,
    );
    expect(schema).toMatch(/reporter\s+User\s+@relation\(.*onDelete: Restrict\)/);
    expect(schema).toMatch(/booking\s+Booking\s+@relation\(.*onDelete: Restrict\)/);
  });

  it('only adds: the new table and its two foreign keys, no change to existing data or tables', () => {
    const statements = sql
      .replace(/^--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter((statement) => statement !== '');

    expect(statements).toHaveLength(3);
    expect(statements[0]).toMatch(/^CREATE TABLE `reports`/);
    expect(statements[1]).toMatch(/^ALTER TABLE `reports` ADD CONSTRAINT/);
    expect(statements[2]).toMatch(/^ALTER TABLE `reports` ADD CONSTRAINT/);
    expect(sql).not.toMatch(/\b(INSERT|TRUNCATE|DROP|RENAME)\b|^UPDATE |^DELETE /im);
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

describe('the migration booking_messages', () => {
  const folder = readdirSync(new URL('../../prisma/migrations/', import.meta.url)).find((name) =>
    name.endsWith('_booking_messages'),
  );
  const sql = readFileSync(
    new URL(`../../prisma/migrations/${folder}/migration.sql`, import.meta.url),
    'utf8',
  );

  it('creates the table with an index on the booking', () => {
    expect(sql).toContain('CREATE TABLE `booking_messages`');
    expect(sql).toContain('INDEX `booking_messages_bookingId_idx`(`bookingId`)');
  });

  it('keeps the text long and the message unread at first', () => {
    expect(sql).toContain('`text` TEXT NOT NULL');
    expect(sql).toContain('`readAt` DATETIME(3) NULL');
  });

  it('only adds a table', () => {
    expect(sql).not.toMatch(/DROP|MODIFY|CHANGE/);
  });
});

describe('the migration add_favourite', () => {
  const folder = readdirSync(new URL('../../prisma/migrations/', import.meta.url)).find((name) =>
    name.endsWith('_add_favourite'),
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

  it('creates the table favourites with its fields', () => {
    expect(sql).toMatch(/CREATE TABLE `favourites`/);
    for (const column of ['id', 'userId', 'providerId', 'createdAt']) {
      expect(sql, column).toContain('`' + column + '`');
    }
  });

  it('lets a user save a provider only once, and has an index on providerId', () => {
    expect(sql).toMatch(
      /UNIQUE INDEX `favourites_userId_providerId_key`\(`userId`, `providerId`\)/,
    );
    expect(sql).toMatch(/INDEX `favourites_providerId_idx`\(`providerId`\)/);
  });

  it('removes a favourite with its user and with its provider profile', () => {
    expect(sql).toMatch(
      /`favourites_userId_fkey` FOREIGN KEY \(`userId`\) REFERENCES `users`\(`id`\) ON DELETE CASCADE/,
    );
    expect(sql).toMatch(
      /`favourites_providerId_fkey` FOREIGN KEY \(`providerId`\) REFERENCES `provider_profiles`\(`id`\) ON DELETE CASCADE/,
    );
  });
});

describe('the migration make_chat_message_flag_enum', () => {
  const folder = readdirSync(new URL('../../prisma/migrations/', import.meta.url)).find((name) =>
    name.endsWith('_make_chat_message_flag_enum'),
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

  it('only changes the type of the column, with the lowercase values the code already wrote', () => {
    const statements = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(statements.trim()).toBe(
      "ALTER TABLE `chat_messages` MODIFY `flag` ENUM('off_topic', 'abusive', 'harmful') NULL;",
    );
  });
});

describe('the migration add_availability', () => {
  const folder = readdirSync(new URL('../../prisma/migrations/', import.meta.url)).find((name) =>
    name.endsWith('_add_availability'),
  );
  const sql = folder
    ? readFileSync(
        new URL(`../../prisma/migrations/${folder}/migration.sql`, import.meta.url),
        'utf8',
      )
    : '';

  it('exists and is dated after the trade request migration', () => {
    expect(folder).toBeDefined();
    expect(folder! > '20261218190000').toBe(true);
  });

  it('creates weekly_availabilities with minutes since midnight', () => {
    expect(sql).toMatch(/CREATE TABLE `weekly_availabilities`/);
    for (const column of ['id', 'providerId', 'weekday', 'startMinute', 'endMinute']) {
      expect(sql, column).toContain('`' + column + '`');
    }
    expect(sql).toMatch(/`startMinute` INTEGER NOT NULL/);
  });

  it('creates time_offs with a date range and an optional reason', () => {
    expect(sql).toMatch(/CREATE TABLE `time_offs`/);
    expect(sql).toMatch(/`from` DATETIME\(3\) NOT NULL/);
    expect(sql).toMatch(/`to` DATETIME\(3\) NOT NULL/);
    expect(sql).toMatch(/`reason` TEXT NULL/);
  });

  it.each(['weekly_availabilities', 'time_offs'])(
    '%s has an index on providerId and goes with the provider profile',
    (table) => {
      expect(sql).toContain(`INDEX \`${table}_providerId_idx\`(\`providerId\`)`);
      expect(sql).toContain(
        `\`${table}_providerId_fkey\` FOREIGN KEY (\`providerId\`) REFERENCES \`provider_profiles\`(\`id\`) ON DELETE CASCADE`,
      );
    },
  );

  it('only creates the two tables and their foreign keys, and changes no data', () => {
    const statements = sql
      .replace(/^--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter((statement) => statement !== '');

    expect(statements).toHaveLength(4);
    expect(statements.filter((statement) => statement.startsWith('CREATE TABLE'))).toHaveLength(2);
    expect(statements.filter((statement) => statement.startsWith('ALTER TABLE'))).toHaveLength(2);
    expect(sql).not.toMatch(/\b(INSERT|TRUNCATE|DROP|RENAME|MODIFY)\b|^UPDATE |^DELETE /im);
  });
});
