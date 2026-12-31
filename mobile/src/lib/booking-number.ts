import i18n from '@/i18n';

// The number of a booking, "DPN-26-000123" (docs/bookings.md, "Booking number"): the same text on the
// booking, the receipt and the reports. The number itself is never translated; only the word before it
// is ("N° ", "رقم ", "No. ").

// A number is written left to right, also inside an Arabic sentence: the isolate marks keep its dashes
// and digits in order.
const LTR_ISOLATE = '\u2066';
const POP_ISOLATE = '\u2069';

// "N° DPN-26-000123", in the language of the app.
export function bookingNumberText(number: string): string {
  return i18n.t('bookingNumber.label', { number: `${LTR_ISOLATE}${number}${POP_ISOLATE}` });
}

// What a screen reader says: the label, then the number character by character groups ("DPN 26 000123").
export function bookingNumberSpoken(number: string): string {
  return i18n.t('bookingNumber.label', { number: number.replaceAll('-', ' ') });
}

// The text put in the clipboard: the number alone, without the word before it or the isolate marks, so
// it can be pasted in a message or a search field.
export function bookingNumberToCopy(number: string): string {
  return number.trim();
}
