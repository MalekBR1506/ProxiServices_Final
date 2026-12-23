import {
  acceptBody,
  estimateAllowsStart,
  completeBody,
  decisionBody,
  estimateAmounts,
  estimatePath,
  needsOverrunReason,
  overrunLimit,
  parseEstimate,
  type EstimateForm,
} from '@/lib/estimate';

const form = (over: Partial<EstimateForm> = {}): EstimateForm => ({
  mode: 'single',
  min: '80',
  max: '',
  note: '',
  ...over,
});

describe('parseEstimate', () => {
  it('reads one price in dinars as millimes', () => {
    expect(parseEstimate(form({ min: '85,5' }))).toEqual({
      ok: true,
      estimate: { minMillimes: 85_500 },
    });
  });

  it('ignores the top field in the single mode', () => {
    expect(parseEstimate(form({ max: 'abc' }))).toEqual({
      ok: true,
      estimate: { minMillimes: 80_000 },
    });
  });

  it('reads a range, and the same price twice', () => {
    expect(parseEstimate(form({ mode: 'range', min: '80', max: '100' }))).toEqual({
      ok: true,
      estimate: { minMillimes: 80_000, maxMillimes: 100_000 },
    });
    expect(parseEstimate(form({ mode: 'range', min: '80', max: '80' })).ok).toBe(true);
  });

  it('refuses a top below the bottom, on the top field', () => {
    expect(parseEstimate(form({ mode: 'range', min: '100', max: '80' }))).toEqual({
      ok: false,
      field: 'max',
      error: 'rangeOrder',
    });
  });

  it.each([
    ['', 'empty'],
    ['abc', 'invalid'],
    ['0', 'zero'],
    ['100001', 'tooBig'],
  ] as const)('refuses the price "%s": %s, on the bottom field', (min, error) => {
    expect(parseEstimate(form({ min }))).toEqual({ ok: false, field: 'min', error });
  });

  it('refuses an empty or wrong top in the range mode', () => {
    expect(parseEstimate(form({ mode: 'range', max: '' }))).toMatchObject({
      ok: false,
      field: 'max',
      error: 'empty',
    });
  });

  it('keeps a trimmed note, drops an empty one, and cuts it at 200 characters', () => {
    expect(parseEstimate(form({ note: '  Pièces en plus ' }))).toEqual({
      ok: true,
      estimate: { minMillimes: 80_000, note: 'Pièces en plus' },
    });
    expect(parseEstimate(form({ note: '   ' }))).toEqual({
      ok: true,
      estimate: { minMillimes: 80_000 },
    });
    const long = parseEstimate(form({ note: 'x'.repeat(300) }));
    expect(long.ok && long.estimate.note?.length).toBe(200);
  });
});

describe('the bodies and the path', () => {
  it('builds the accept body, the answer body and the path', () => {
    expect(acceptBody({ minMillimes: 1 })).toEqual({
      status: 'ACCEPTED',
      estimate: { minMillimes: 1 },
    });
    expect(decisionBody('REFUSED')).toEqual({ decision: 'REFUSED' });
    expect(estimatePath('abc 1')).toBe('/api/bookings/abc%201/estimate');
  });

  it('sends the reason only when there is one', () => {
    expect(completeBody(90_000)).toEqual({ status: 'COMPLETED', finalPriceMillimes: 90_000 });
    expect(completeBody(90_000, '  ')).toEqual({ status: 'COMPLETED', finalPriceMillimes: 90_000 });
    expect(completeBody(150_000, ' Ballon changé ')).toEqual({
      status: 'COMPLETED',
      finalPriceMillimes: 150_000,
      finalPriceReason: 'Ballon changé',
    });
  });
});

describe('the final price against the estimate', () => {
  const range = { minMillimes: 80_000, maxMillimes: 100_000 };

  it('has the same limit as the server: 20 % above the top, rounded down', () => {
    expect(overrunLimit(range)).toBe(120_000);
    expect(overrunLimit({ minMillimes: 50_000, maxMillimes: null })).toBe(60_000);
    expect(overrunLimit({ minMillimes: 1_001, maxMillimes: null })).toBe(1_201);
  });

  it('needs a reason only above the limit, and only with an estimate', () => {
    expect(needsOverrunReason(120_000, range)).toBe(false);
    expect(needsOverrunReason(120_001, range)).toBe(true);
    expect(needsOverrunReason(9_000_000, null)).toBe(false);
    expect(needsOverrunReason(9_000_000, undefined)).toBe(false);
  });

  it('shows the amounts in dinars, one price as the same number twice', () => {
    expect(estimateAmounts(range)).toEqual({ min: 80, max: 100 });
    expect(estimateAmounts({ minMillimes: 85_500, maxMillimes: null })).toEqual({
      min: 85.5,
      max: 85.5,
    });
  });
});

describe('estimateAllowsStart', () => {
  it('waits for the client, but not for a booking without an estimate', () => {
    expect(estimateAllowsStart(null)).toBe(true);
    expect(estimateAllowsStart({ status: 'CONFIRMED' })).toBe(true);
    expect(estimateAllowsStart({ status: 'PENDING' })).toBe(false);
    expect(estimateAllowsStart({ status: 'REFUSED' })).toBe(false);
  });
});
