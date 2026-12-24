import { describe, expect, it } from 'vitest';

import { adapterInput, createDatabaseAdapter, readDatabaseSettings } from '../../lib/db-settings';

// The optional TLS and pool settings of the database connection (lib/db-settings.ts). No database is
// needed: the address is only parsed.

const URL_WITH_PASSWORD = 'mysql://app:s3cr%40t@db.example.test:3307/proxi';

describe('reading the settings', () => {
  it('has no TLS and the default pool when nothing is set', () => {
    expect(readDatabaseSettings({})).toEqual({ ssl: 'off', poolLimit: null });
  });

  it('treats empty and blank values as not set', () => {
    expect(readDatabaseSettings({ DATABASE_SSL: '', DATABASE_POOL_LIMIT: '  ' })).toEqual({
      ssl: 'off',
      poolLimit: null,
    });
  });

  it('reads DATABASE_SSL', () => {
    expect(readDatabaseSettings({ DATABASE_SSL: 'false' }).ssl).toBe('off');
    expect(readDatabaseSettings({ DATABASE_SSL: 'true' }).ssl).toBe('verify');
    expect(readDatabaseSettings({ DATABASE_SSL: 'no-verify' }).ssl).toBe('no-verify');
    expect(readDatabaseSettings({ DATABASE_SSL: ' true ' }).ssl).toBe('verify');
  });

  it('reads DATABASE_POOL_LIMIT', () => {
    expect(readDatabaseSettings({ DATABASE_POOL_LIMIT: '3' }).poolLimit).toBe(3);
    expect(readDatabaseSettings({ DATABASE_POOL_LIMIT: '25' }).poolLimit).toBe(25);
  });

  it.each(['TRUE', 'yes', '1', 'on', 'verify', 'no_verify'])('refuses DATABASE_SSL=%s', (value) => {
    expect(() => readDatabaseSettings({ DATABASE_SSL: value })).toThrow(
      /Invalid database settings: DATABASE_SSL must be "true", "false" or "no-verify"/,
    );
  });

  it.each(['0', '-1', '2.5', 'abc', '03', '1e3', '99999999999999999999'])(
    'refuses DATABASE_POOL_LIMIT=%s',
    (value) => {
      expect(() => readDatabaseSettings({ DATABASE_POOL_LIMIT: value })).toThrow(
        /DATABASE_POOL_LIMIT must be a positive whole number/,
      );
    },
  );

  it('names every bad setting in one message', () => {
    expect(() => readDatabaseSettings({ DATABASE_SSL: 'maybe', DATABASE_POOL_LIMIT: '0' })).toThrow(
      /DATABASE_SSL must be .*; DATABASE_POOL_LIMIT must be/,
    );
  });

  it('does not print the bad value in the message', () => {
    try {
      readDatabaseSettings({ DATABASE_SSL: 'super-secret-value' });
      expect.unreachable();
    } catch (error) {
      expect(String((error as Error).message)).not.toContain('super-secret-value');
    }
  });
});

describe('what is given to the driver', () => {
  const off = { ssl: 'off', poolLimit: null } as const;

  it('is the address itself when no setting is on (as before)', () => {
    expect(adapterInput(URL_WITH_PASSWORD, off)).toBe(URL_WITH_PASSWORD);
    expect(adapterInput('mysql://root@localhost:3306/proxiservice', off)).toBe(
      'mysql://root@localhost:3306/proxiservice',
    );
  });

  it('splits the address and turns TLS on with the certificate check', () => {
    expect(adapterInput(URL_WITH_PASSWORD, { ssl: 'verify', poolLimit: null })).toEqual({
      host: 'db.example.test',
      port: 3307,
      user: 'app',
      password: 's3cr@t',
      database: 'proxi',
      ssl: { rejectUnauthorized: true },
    });
  });

  it('turns TLS on without the certificate check for no-verify', () => {
    expect(adapterInput(URL_WITH_PASSWORD, { ssl: 'no-verify', poolLimit: null })).toMatchObject({
      ssl: { rejectUnauthorized: false },
    });
  });

  it('sets the pool size and leaves TLS out when only the pool is set', () => {
    const input = adapterInput(URL_WITH_PASSWORD, { ssl: 'off', poolLimit: 3 });
    expect(input).toMatchObject({ connectionLimit: 3, host: 'db.example.test' });
    expect(input).not.toHaveProperty('ssl');
  });

  it('sets both together', () => {
    expect(adapterInput(URL_WITH_PASSWORD, { ssl: 'no-verify', poolLimit: 5 })).toMatchObject({
      ssl: { rejectUnauthorized: false },
      connectionLimit: 5,
    });
  });

  it('uses the port 3306 and an empty password when the address has none', () => {
    expect(
      adapterInput('mariadb://root@localhost/proxi', { ssl: 'verify', poolLimit: null }),
    ).toMatchObject({
      host: 'localhost',
      port: 3306,
      user: 'root',
      password: '',
      database: 'proxi',
    });
  });

  it('refuses an address without a database or a host, without printing it', () => {
    for (const bad of ['not a url', 'mysql://app:pw@host:3306', 'mysql://app:pw@host:3306/']) {
      try {
        adapterInput(bad, { ssl: 'verify', poolLimit: null });
        expect.unreachable();
      } catch (error) {
        const message = String((error as Error).message);
        expect(message).toMatch(/DATABASE_URL is not a valid address/);
        expect(message).not.toContain('pw');
      }
    }
  });

  it('builds the adapter from the environment, and fails on a bad setting', () => {
    const adapter = createDatabaseAdapter(URL_WITH_PASSWORD, {
      DATABASE_SSL: 'no-verify',
      DATABASE_POOL_LIMIT: '3',
    });
    expect(adapter.provider).toBe('mysql');
    expect(() => createDatabaseAdapter(URL_WITH_PASSWORD, { DATABASE_SSL: 'maybe' })).toThrow(
      /Invalid database settings/,
    );
  });
});
