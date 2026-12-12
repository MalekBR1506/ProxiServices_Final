import { describe, expect, it } from 'vitest';

import { assertTestDatabase, databaseName } from './test-database';

describe('databaseName', () => {
  it('reads the database of a connection string', () => {
    expect(databaseName('mysql://root:@localhost:3306/proxiservice_test')).toBe(
      'proxiservice_test',
    );
    expect(
      databaseName('mysql://root:root@127.0.0.1:3306/proxiservice_test?connect_timeout=5'),
    ).toBe('proxiservice_test');
  });

  it('is empty when the string is not a URL', () => {
    expect(databaseName('not a url')).toBe('');
  });
});

describe('assertTestDatabase', () => {
  it('accepts a database whose name ends in _test', () => {
    expect(() =>
      assertTestDatabase('mysql://root:@localhost:3306/proxiservice_test'),
    ).not.toThrow();
  });

  it('refuses the development database', () => {
    expect(() => assertTestDatabase('mysql://root:@localhost:3306/proxiservice')).toThrow(
      /not a test database/,
    );
  });

  it('refuses a name that only contains test', () => {
    expect(() => assertTestDatabase('mysql://root:@localhost:3306/test_proxiservice')).toThrow();
  });

  it('refuses a missing or broken DATABASE_URL', () => {
    expect(() => assertTestDatabase(undefined)).toThrow(/DATABASE_URL is not set/);
    expect(() => assertTestDatabase('')).toThrow(/DATABASE_URL is not set/);
    expect(() => assertTestDatabase('not a url')).toThrow(/not a test database/);
  });
});
