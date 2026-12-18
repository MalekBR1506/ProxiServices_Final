import { describe, expect, it } from 'vitest';

import { scrubEvent, scrubString } from '@/lib/monitoring/scrub-event';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl';

function dirtyEvent() {
  return {
    message: 'Call from 98 123 456 failed for ali@example.com',
    exception: { values: [{ type: 'Error', value: 'Bad number +216 98123456 and 0021622334455' }] },
    request: {
      url: 'https://api.test/api/x',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + JWT,
        Cookie: 'session=abc',
        'Set-Cookie': 'session=def',
        'X-Api-Key': 'k-123',
        'x-refresh-token': 'r-1',
        'Content-Type': 'application/json',
      },
      cookies: { session: 'abc' },
      data: { email: 'ali@example.com', password: 'pw' },
    },
    user: { id: 'u1', email: 'ali@example.com', ip_address: '1.2.3.4' },
    breadcrumbs: [
      {
        category: 'fetch',
        message: 'token ' + JWT,
        data: { url: '/api/x', note: 'mail ali@example.com' },
      },
    ],
    extra: { phone: '22 334 455', nested: { list: ['bob@example.org'] } },
    contexts: { custom: { contact: '+216 98 123 456' } },
  };
}

describe('scrubEvent', () => {
  it('removes personal data from every part of the event', () => {
    const out = scrubEvent(dirtyEvent());
    expect(out).not.toBeNull();
    const text = JSON.stringify(out);
    for (const secret of [
      JWT,
      'Bearer',
      'session=abc',
      'session=def',
      'k-123',
      'r-1',
      'ali@example.com',
      'bob@example.org',
      '98 123 456',
      '98123456',
      '22334455',
      '22 334 455',
      '1.2.3.4',
      'pw',
    ]) {
      expect(text).not.toContain(secret);
    }
    expect(out).not.toHaveProperty('user');
    expect(out?.request).not.toHaveProperty('cookies');
    expect(out?.request).not.toHaveProperty('data');
    expect(out?.request.headers.Authorization).toBe('[removed]');
    expect(out?.request.headers.Cookie).toBe('[removed]');
  });

  it('keeps what is not personal', () => {
    const out = scrubEvent(dirtyEvent());
    expect(out?.request.url).toBe('https://api.test/api/x');
    expect(out?.request.method).toBe('POST');
    expect(out?.request.headers['Content-Type']).toBe('application/json');
    expect(out?.breadcrumbs[0].data.url).toBe('/api/x');
    expect(out?.exception.values[0].type).toBe('Error');
  });

  it('does not change the event it receives', () => {
    const event = dirtyEvent();
    scrubEvent(event);
    expect(event).toEqual(dirtyEvent());
  });

  it('does not throw on an empty event or on missing fields', () => {
    expect(scrubEvent({})).toEqual({});
    expect(scrubEvent({ request: {}, breadcrumbs: [], user: undefined })).toEqual({
      request: {},
      breadcrumbs: [],
    });
  });

  it('drops the event when scrubbing fails', () => {
    const event = {
      get boom(): string {
        throw new Error('fail');
      },
    };
    expect(scrubEvent(event)).toBeNull();
  });
});

describe('scrubString', () => {
  it('removes emails, Tunisian phone numbers and tokens', () => {
    expect(scrubString('a@b.tn')).toBe('[removed]');
    expect(scrubString('tel 98123456.')).toBe('tel [removed].');
    expect(scrubString('tel +216 98 12 34 56')).toBe('tel [removed]');
    expect(scrubString('Authorization: Bearer abc.def')).toBe('Authorization: [removed]');
  });

  it('keeps longer numbers and plain text', () => {
    expect(scrubString('timestamp 1766000000000 line 42')).toBe('timestamp 1766000000000 line 42');
  });
});
