import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  AdminActionType,
  AdminTargetType,
  ProviderStatus,
  Role,
  TradeRequestStatus,
} from '../../app/generated/prisma/client';
import { categories, newCategories } from '../../prisma/data/categories';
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

  it('AdminActionType has the six actions of the admin log', () => {
    expect(Object.values(AdminActionType)).toEqual([
      'PROVIDER_APPROVED',
      'PROVIDER_SUSPENDED',
      'REPORT_STATUS_CHANGED',
      'CHAT_FLAG_REVIEWED',
      'TRADE_REQUEST_ACCEPTED',
      'TRADE_REQUEST_REFUSED',
    ]);
  });

  it('TradeRequestStatus has the three states of a trade request', () => {
    expect(Object.values(TradeRequestStatus)).toEqual(['PENDING', 'ACCEPTED', 'REFUSED']);
  });

  it('AdminTargetType has the four things an admin can act on', () => {
    expect(Object.values(AdminTargetType)).toEqual([
      'PROVIDER',
      'REPORT',
      'CHAT_MESSAGE',
      'TRADE_REQUEST',
    ]);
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

describe('the seed', () => {
  const seed = readFileSync(new URL('../../prisma/seed.ts', import.meta.url), 'utf8');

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

describe('the migration add_trade_request', () => {
  const folder = readdirSync(new URL('../../prisma/migrations/', import.meta.url)).find((name) =>
    name.endsWith('_add_trade_request'),
  );
  const sql = folder
    ? readFileSync(
        new URL(`../../prisma/migrations/${folder}/migration.sql`, import.meta.url),
        'utf8',
      )
    : '';

  it('exists and is dated after the favourites migration', () => {
    expect(folder).toBeDefined();
    expect(folder! > '20261218170000').toBe(true);
  });

  it('creates the table trade_requests with the status PENDING by default', () => {
    expect(sql).toMatch(/CREATE TABLE `trade_requests`/);
    expect(sql).toMatch(
      /`status` ENUM\('PENDING', 'ACCEPTED', 'REFUSED'\) NOT NULL DEFAULT 'PENDING'/,
    );
    expect(sql).toMatch(/`reason` TEXT NULL/);
    expect(sql).toMatch(/`decidedAt` DATETIME\(3\) NULL/);
  });

  it('indexes the status and the provider', () => {
    expect(sql).toMatch(/INDEX `trade_requests_status_idx`\(`status`\)/);
    expect(sql).toMatch(/INDEX `trade_requests_providerId_idx`\(`providerId`\)/);
  });

  it('links the provider profile and deletes the requests with it', () => {
    expect(sql).toMatch(
      /FOREIGN KEY \(`providerId`\) REFERENCES `provider_profiles`\(`id`\) ON DELETE CASCADE/,
    );
  });

  it('only adds the new table: no change to existing tables or data', () => {
    const statements = sql
      .replace(/^--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter((statement) => statement !== '');

    expect(statements).toHaveLength(2);
    expect(statements[0]).toMatch(/^CREATE TABLE `trade_requests`/);
    expect(statements[1]).toMatch(/^ALTER TABLE `trade_requests` ADD CONSTRAINT/);
    expect(sql).not.toMatch(/\b(INSERT|TRUNCATE|DROP|RENAME|MODIFY)\b|^UPDATE |^DELETE /im);
  });
});

describe('the trades of the seed', () => {
  const NEW_SLUGS = [
    'gardening',
    'masonry',
    'tiling',
    'heating',
    'ironwork',
    'aluminium-joinery',
    'moving',
    'satellite-tv',
  ];

  it('has the 8 new trades', () => {
    expect(newCategories.map((category) => category.slug)).toEqual(NEW_SLUGS);
  });

  it('has 16 trades with a slug that is unique (the seed upserts by slug)', () => {
    const slugs = categories.map((category) => category.slug);
    expect(slugs).toHaveLength(16);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('gives every trade a name in French, Arabic and English and an icon', () => {
    for (const category of categories) {
      expect(category.nameFr.trim()).not.toBe('');
      expect(category.nameEn.trim()).not.toBe('');
      expect(category.nameAr).toMatch(/[\u0600-\u06FF]/);
      expect(category.icon).toMatch(/^[a-z][a-z-]*$/);
      expect(category.slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
    }
  });

  it('is what the seed upserts, by slug, and the seed deletes nothing', () => {
    const seed = readFileSync(new URL('../../prisma/seed.ts', import.meta.url), 'utf8');
    expect(seed).toContain("from './data/categories'");
    expect(seed).toMatch(/prisma\.category\.upsert\(\{\s*where: \{ slug \}/);
    expect(seed).not.toMatch(/\.delete(Many)?\(|TRUNCATE/i);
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
