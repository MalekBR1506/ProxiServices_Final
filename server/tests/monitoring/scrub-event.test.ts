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

describe('the ids of Sentry are never changed', () => {
  const EVENT_ID = 'ab12345678cdef0123456789abcdef01';
  const TRACE_ID = '12345678901234567890123456789012';
  const SPAN_ID = 'a1234567890bcdef';
  const UPDATE_ID = '12345678-1234-4abc-8def-123456789012';

  it('keeps event_id, trace_id, span_id and a UUID with 8 or more digits in a row', () => {
    const event = {
      event_id: EVENT_ID,
      contexts: { trace: { trace_id: TRACE_ID, span_id: SPAN_ID } },
      tags: { session: '98765432abcd', update_id: UPDATE_ID, build: 'v12345678' },
      extra: { hex: 'deadbeef12345678cafe' },
    };
    expect(scrubEvent(event)).toEqual(event);
  });

  it('keeps random hex ids: none is altered', () => {
    let seed = 12345;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed;
    };
    for (let i = 0; i < 2000; i += 1) {
      const id = Array.from({ length: 32 }, () => (next() % 16).toString(16)).join('');
      expect(scrubEvent({ event_id: id })).toEqual({ event_id: id });
    }
  });

  it('still removes the phone numbers it removed before', () => {
    for (const phone of [
      '22 123 456',
      '22.123.456',
      '22-123-456',
      '22123456',
      '+21622123456',
      '+216 22 123 456',
      '0021622123456',
      '00216 22 123 456',
    ]) {
      expect(scrubString(`call ${phone} now`)).toBe('call [removed] now');
    }
    expect(scrubString('tel:22.123.456')).toBe('tel:[removed]');
    expect(scrubString('(22123456)')).toBe('([removed])');
  });

  it('does not take a number glued to letters for a phone', () => {
    expect(scrubString('abc22123456')).toBe('abc22123456');
    expect(scrubString('22123456abc')).toBe('22123456abc');
  });
});
