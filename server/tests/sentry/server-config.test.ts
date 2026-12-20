import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const init = vi.fn();
vi.mock('@sentry/nextjs', () => ({ init, captureRequestError: vi.fn() }));

async function load(dsn: string | undefined) {
  vi.resetModules();
  if (dsn === undefined) vi.stubEnv('SENTRY_DSN', '');
  else vi.stubEnv('SENTRY_DSN', dsn);
  if (dsn === undefined) delete process.env.SENTRY_DSN;
  await import('../../sentry.server.config');
}

describe('sentry.server.config', () => {
  beforeEach(() => init.mockClear());
  afterEach(() => vi.unstubAllEnvs());

  it('does not initialise Sentry when SENTRY_DSN is empty', async () => {
    await load('');
    expect(init).not.toHaveBeenCalled();
  });

  it('does not initialise Sentry when SENTRY_DSN is only spaces', async () => {
    await load('   ');
    expect(init).not.toHaveBeenCalled();
  });

  it('does not initialise Sentry when SENTRY_DSN is not set', async () => {
    await load(undefined);
    expect(init).not.toHaveBeenCalled();
  });

  it('initialises Sentry with personal data collection off when SENTRY_DSN is set', async () => {
    await load('https://key@example.invalid/1');
    expect(init).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://key@example.invalid/1',
        dataCollection: expect.objectContaining({
          userInfo: false,
          cookies: false,
          httpBodies: [],
        }),
      }),
    );
  });
});
