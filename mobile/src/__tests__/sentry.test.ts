import * as Sentry from '@sentry/react-native';

import { initSentry } from '@/lib/sentry';

jest.mock('@sentry/react-native', () => ({ init: jest.fn() }));

const init = jest.mocked(Sentry.init);

describe('initSentry', () => {
  const saved = process.env.EXPO_PUBLIC_SENTRY_DSN;

  beforeEach(() => init.mockClear());
  afterAll(() => {
    if (saved === undefined) delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    else process.env.EXPO_PUBLIC_SENTRY_DSN = saved;
  });

  it('does not initialise Sentry when the DSN is empty', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = '';
    expect(initSentry()).toBe(false);
    expect(init).not.toHaveBeenCalled();
  });

  it('does not initialise Sentry when the DSN is blank', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = '   ';
    expect(initSentry()).toBe(false);
    expect(init).not.toHaveBeenCalled();
  });

  it('does not initialise Sentry when the DSN is not set', () => {
    delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    expect(initSentry()).toBe(false);
    expect(init).not.toHaveBeenCalled();
  });

  it('initialises Sentry for JavaScript errors only, without personal data', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://key@example.invalid/1';
    expect(initSentry()).toBe(true);
    expect(init).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://key@example.invalid/1',
        enableNative: false,
        sendDefaultPii: false,
        tracesSampleRate: 0,
        beforeSend: expect.any(Function),
      }),
    );
  });

  it('keeps only the url, method and status of an API call breadcrumb', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://key@example.invalid/1';
    initSentry();
    const hook = init.mock.calls[0][0].beforeBreadcrumb;
    if (!hook) throw new Error('beforeBreadcrumb is not set');
    const out = hook({
      category: 'fetch',
      data: {
        url: '/api/x',
        method: 'POST',
        status_code: 500,
        headers: { Authorization: 'x' },
        body: 'b',
      },
    });
    expect(out?.data).toEqual({ url: '/api/x', method: 'POST', status_code: 500 });
    const other = { category: 'ui.click', message: 'a' };
    expect(hook(other)).toBe(other);
  });
});
