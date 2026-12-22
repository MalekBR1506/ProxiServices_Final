// The final price of a job (M22): the provider types it in dinars when completing a booking, the app sends
// it in millimes (1 DT = 1000 millimes) as `finalPriceMillimes` (docs/api-contract.md). Pure rules here, no
// React, tested in __tests__/final-price.test.ts. The texts of the errors are in the dictionaries (group
// "finalPrice").

export const MIN_FINAL_PRICE_MILLIMES = 1;
// The server refuses more than 100 000 DT (FINAL_PRICE_MAX in server/lib/validation/booking.ts).
export const MAX_FINAL_PRICE_MILLIMES = 100_000_000;
export const MAX_FINAL_PRICE_DT = MAX_FINAL_PRICE_MILLIMES / 1000;

export type FinalPriceError = 'empty' | 'invalid' | 'zero' | 'tooBig';

export type FinalPriceResult =
  { ok: true; millimes: number } | { ok: false; error: FinalPriceError };

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';

// "٨٥٫٥" and "85,5" are read like "85.5": Arabic digits, the Arabic decimal and thousands signs, no-break
// and thin spaces.
function normalize(input: string): string {
  return input
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_INDIC.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN.indexOf(digit)))
    .replace(/[٫،]/g, ',')
    .replace(/[\s\u00A0\u202F٬]/g, '')
    .replace(',', '.');
}

// "85,5" -> 85500, "85.500" -> 85500 (a dinar has 3 decimals, so a dot or a comma is always the decimal
// sign), "85" -> 85000. A price needs digits only, one decimal sign and at most 3 decimals: "8 5,5" is
// read as 85,5 (spaces are ignored), "1.000,5" and "85,5555" are invalid, so is any letter or sign.
export function parseFinalPrice(input: string): FinalPriceResult {
  const text = normalize(input.trim());
  if (text === '') return { ok: false, error: 'empty' };
  if (!/^\d*\.?\d*$/.test(text) || !/\d/.test(text)) return { ok: false, error: 'invalid' };

  const [whole = '', fraction = ''] = text.split('.');
  if (fraction.length > 3) return { ok: false, error: 'invalid' };
  // A very long number is "too big" without being turned into a float.
  if (whole.replace(/^0+/, '').length > 6) return { ok: false, error: 'tooBig' };

  const millimes = Number(whole === '' ? '0' : whole) * 1000 + Number(fraction.padEnd(3, '0'));
  if (millimes < MIN_FINAL_PRICE_MILLIMES) return { ok: false, error: 'zero' };
  if (millimes > MAX_FINAL_PRICE_MILLIMES) return { ok: false, error: 'tooBig' };
  return { ok: true, millimes };
}

// 85500 -> "85,5", 85000 -> "85", 12345 -> "12,345": the text of the field for an amount in millimes.
export function millimesToField(millimes: number): string {
  const whole = Math.trunc(millimes / 1000);
  const fraction = String(millimes % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '');
  return fraction === '' ? String(whole) : `${whole},${fraction}`;
}

type QuoteService = { priceMin: string | null; priceMax: string | null } | null | undefined;

// The price of the quote, as the text to prefill: the service has ONE price (both ends equal, or only one
// end). A range ("40 – 80") is not a quote, so the field starts empty. null when there is nothing to prefill.
export function quoteFieldText(service: QuoteService): string | null {
  if (!service) return null;
  const ends = [service.priceMin, service.priceMax].filter(
    (end): end is string => end !== null && end.trim() !== '',
  );
  if (ends.length === 0) return null;
  const parsed = ends.map(parseFinalPrice);
  if (parsed.some((result) => !result.ok)) return null;
  const values = parsed.map((result) => (result.ok ? result.millimes : 0));
  if (values.length === 2 && values[0] !== values[1]) return null;
  return millimesToField(values[0]);
}

// What the sheet shows for the text typed so far. The error only appears once the provider has tried to
// confirm (or left the field), never while they are still typing the first digits.
export type FinalPriceView = {
  error: FinalPriceError | null;
  // "Confirmer et terminer" stays pressable with a wrong price (the press shows what is wrong); while the
  // price is being sent it is disabled and spins.
  confirmDisabled: boolean;
  confirmLoading: boolean;
  // "Annuler" and the closing of the sheet wait until the server has answered.
  cancelDisabled: boolean;
};

export function finalPriceView(text: string, showError: boolean, sending: boolean): FinalPriceView {
  const result = parseFinalPrice(text);
  return {
    error: showError && !result.ok ? result.error : null,
    confirmDisabled: sending,
    confirmLoading: sending,
    cancelDisabled: sending,
  };
}

// The body of PATCH /api/bookings/{id}/status for a job: `{ status }`, and for COMPLETED also the final
// price in millimes (the server refuses COMPLETED without it, and the price with any other status).
export function jobStatusBody(
  action: 'IN_PROGRESS' | 'COMPLETED',
  finalPriceMillimes?: number,
): { status: 'IN_PROGRESS' | 'COMPLETED'; finalPriceMillimes?: number } {
  if (action === 'COMPLETED' && finalPriceMillimes !== undefined) {
    return { status: action, finalPriceMillimes };
  }
  return { status: action };
}
