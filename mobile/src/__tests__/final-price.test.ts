import {
  MAX_FINAL_PRICE_MILLIMES,
  finalPriceView,
  jobStatusBody,
  millimesToField,
  parseFinalPrice,
  quoteFieldText,
} from '@/lib/final-price';

const ok = (millimes: number) => ({ ok: true, millimes });
const fail = (error: string) => ({ ok: false, error });

describe('parseFinalPrice (dinars typed, millimes out)', () => {
  it('reads a comma as the decimal sign: 85,5 -> 85500', () => {
    expect(parseFinalPrice('85,5')).toEqual(ok(85500));
    expect(parseFinalPrice('85,500')).toEqual(ok(85500));
  });

  it('reads a dot as the decimal sign too: "85.500" -> 85500 (3 decimals, not thousands)', () => {
    expect(parseFinalPrice('85.500')).toEqual(ok(85500));
    expect(parseFinalPrice('85.5')).toEqual(ok(85500));
  });

  it('reads whole dinars, millimes and a leading comma', () => {
    expect(parseFinalPrice('85')).toEqual(ok(85000));
    expect(parseFinalPrice('12,345')).toEqual(ok(12345));
    expect(parseFinalPrice('0,001')).toEqual(ok(1));
    expect(parseFinalPrice(',5')).toEqual(ok(500));
    expect(parseFinalPrice('85,')).toEqual(ok(85000));
  });

  it('ignores the spaces around and inside the number', () => {
    expect(parseFinalPrice('  85,5  ')).toEqual(ok(85500));
    expect(parseFinalPrice('1 250')).toEqual(ok(1250000));
    expect(parseFinalPrice('1 250')).toEqual(ok(1250000));
  });

  it('reads Arabic digits and the Arabic decimal sign', () => {
    expect(parseFinalPrice('٨٥٫٥')).toEqual(ok(85500));
    expect(parseFinalPrice('٨٥٫٥٠٠')).toEqual(ok(85500));
  });

  it('has no rounding error on the decimals', () => {
    expect(parseFinalPrice('0,29')).toEqual(ok(290));
    expect(parseFinalPrice('19,99')).toEqual(ok(19990));
    expect(parseFinalPrice('1,005')).toEqual(ok(1005));
  });

  it('refuses an empty field', () => {
    expect(parseFinalPrice('')).toEqual(fail('empty'));
    expect(parseFinalPrice('   ')).toEqual(fail('empty'));
  });

  it('refuses 0 in any form', () => {
    for (const text of ['0', '0,0', '0,000', '00', '0.000']) {
      expect(parseFinalPrice(text)).toEqual(fail('zero'));
    }
  });

  it('refuses more than 100 000 DT, and accepts exactly 100 000 DT', () => {
    expect(parseFinalPrice('100000')).toEqual(ok(MAX_FINAL_PRICE_MILLIMES));
    expect(parseFinalPrice('100 000')).toEqual(ok(MAX_FINAL_PRICE_MILLIMES));
    expect(parseFinalPrice('100000,001')).toEqual(fail('tooBig'));
    expect(parseFinalPrice('100001')).toEqual(fail('tooBig'));
    expect(parseFinalPrice('99999999999999999999')).toEqual(fail('tooBig'));
  });

  it('refuses letters, signs and anything that is not a price', () => {
    for (const text of [
      'abc',
      '85 DT',
      '85dt',
      '-5',
      '+5',
      '8,5,5',
      '1.000,5',
      '85,5555',
      ',',
      '.',
      '1e3',
      '5%',
    ]) {
      expect(parseFinalPrice(text)).toEqual(fail('invalid'));
    }
  });
});

describe('millimesToField', () => {
  it('writes the amount the way a provider types it', () => {
    expect(millimesToField(85500)).toBe('85,5');
    expect(millimesToField(85000)).toBe('85');
    expect(millimesToField(12345)).toBe('12,345');
    expect(millimesToField(1)).toBe('0,001');
  });

  it('is read back as the same amount', () => {
    for (const millimes of [1, 10, 290, 85500, 100000000]) {
      expect(parseFinalPrice(millimesToField(millimes))).toEqual(ok(millimes));
    }
  });
});

describe('quoteFieldText (the price of the quote to prefill)', () => {
  it('prefills a single price', () => {
    expect(quoteFieldText({ priceMin: '85.500', priceMax: '85.500' })).toBe('85,5');
    expect(quoteFieldText({ priceMin: '40', priceMax: null })).toBe('40');
    expect(quoteFieldText({ priceMin: null, priceMax: '60.000' })).toBe('60');
  });

  it('leaves the field empty for a range, no service, no price or a bad price', () => {
    expect(quoteFieldText({ priceMin: '40', priceMax: '80' })).toBeNull();
    expect(quoteFieldText(null)).toBeNull();
    expect(quoteFieldText(undefined)).toBeNull();
    expect(quoteFieldText({ priceMin: null, priceMax: null })).toBeNull();
    expect(quoteFieldText({ priceMin: '', priceMax: ' ' })).toBeNull();
    expect(quoteFieldText({ priceMin: 'abc', priceMax: null })).toBeNull();
  });
});

describe('finalPriceView (the states of the sheet)', () => {
  it('empty, before any try: no error, the confirm button can be pressed', () => {
    expect(finalPriceView('', false, false)).toEqual({
      error: null,
      confirmDisabled: false,
      confirmLoading: false,
      cancelDisabled: false,
    });
  });

  it('shows the error of the price once the provider tried to confirm', () => {
    expect(finalPriceView('', true, false).error).toBe('empty');
    expect(finalPriceView('abc', true, false).error).toBe('invalid');
    expect(finalPriceView('0', true, false).error).toBe('zero');
    expect(finalPriceView('200000', true, false).error).toBe('tooBig');
  });

  it('shows no error for a good price, and none before the first try', () => {
    expect(finalPriceView('85,5', true, false).error).toBeNull();
    expect(finalPriceView('abc', false, false).error).toBeNull();
  });

  it('sending: spinner on confirm, confirm and cancel disabled', () => {
    expect(finalPriceView('85,5', false, true)).toEqual({
      error: null,
      confirmDisabled: true,
      confirmLoading: true,
      cancelDisabled: true,
    });
  });
});

describe('jobStatusBody', () => {
  it('sends the final price with COMPLETED', () => {
    expect(jobStatusBody('COMPLETED', 85500)).toEqual({
      status: 'COMPLETED',
      finalPriceMillimes: 85500,
    });
  });

  it('never sends a price with another status (the server refuses it)', () => {
    expect(jobStatusBody('IN_PROGRESS', 85500)).toEqual({ status: 'IN_PROGRESS' });
    expect(jobStatusBody('IN_PROGRESS')).toEqual({ status: 'IN_PROGRESS' });
  });

  it('sends only the status when there is no price', () => {
    expect(jobStatusBody('COMPLETED')).toEqual({ status: 'COMPLETED' });
  });
});
