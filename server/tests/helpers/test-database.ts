// The integration tests delete every row of their database (resetDb). This check makes sure that
// database is a test one: its name must end in _test (for example proxiservice_test), so a wrong
// DATABASE_URL can never wipe the database of `npm run dev`.

export function databaseName(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  } catch {
    return '';
  }
}

export function assertTestDatabase(url: string | undefined): void {
  if (!url) {
    throw new Error('DATABASE_URL is not set: copy server/.env.test.example to server/.env.test');
  }
  const name = databaseName(url);
  if (!name.endsWith('_test')) {
    throw new Error(
      `Refusing to run: the database "${name}" is not a test database (its name must end in _test). ` +
        'Check DATABASE_URL in server/.env.test.',
    );
  }
}
