// Removes the personal data that is easy to recognise from a message of a client BEFORE it goes to the
// model (docs/chatbot.md, "Privacy and limits"): e-mail addresses and Tunisian phone numbers. The text
// that is stored and the text that is sent are the masked ones, so the model never sees them.
//
// Names and addresses are NOT removed: they can not be recognised reliably in free text (a street, a
// district or a first name looks like any other word). The system prompt tells the model to ignore them.

export const EMAIL_PLACEHOLDER = '[email]';
export const PHONE_PLACEHOLDER = '[phone]';

// local@domain.tld. Letters and digits of any script are allowed, like in the rest of the app.
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu;

// 8 digits, written in one block or in groups separated by a space, a dot or a dash (22123456,
// 22 123 456, 22.123.456, 22-123-456), with an optional country code in front (+216, 00216, 216).
// Digits of any script count (Arabic-Indic digits too). A longer run of digits is not a phone number
// of ours and is left alone (the lookarounds), except for the 8 digits that follow +216.
// Any 8 digits are masked, not only the numbers that start with 2 to 9: it is a privacy filter, and a
// false positive only costs the model a detail it does not need. The one false positive that does
// matter is a date or a time, which the model needs to understand "tomorrow 05-12-2026" or "08.30-12.30":
// those shapes are given back (see isDateOrTime).
const PHONE = /(?<![\p{Nd}+])(?:(?:\+|00)?216[\s.-]?)?\p{Nd}(?:[\s.-]?\p{Nd}){7}(?![\p{Nd}])/gu;

// What a date or a time looks like with 8 digits (only these shapes can be mistaken for a phone number,
// because the 8 digits are separated by dots or dashes). They must be REAL dates: month 01 to 12, day
// 01 to 31, a year in the 1900s or 2000s, so 2026-13-05 or 2212-34-56 stay masked. Written with the
// digits 0-9 only: a date in Arabic-Indic digits is masked (the safe side).
const ISO_DATE = /^(?:19|20)\d{2}([-.])(?:0[1-9]|1[0-2])\1(?:0[1-9]|[12]\d|3[01])$/; // 2026-12-05
const DAY_FIRST_DATE = /^(?:0[1-9]|[12]\d|3[01])([-.])(?:0[1-9]|1[0-2])\1(?:19|20)\d{2}$/; // 05-12-2026
const TIME_RANGE = /^(?:[01]\d|2[0-3])\.[0-5]\d-(?:[01]\d|2[0-3])\.[0-5]\d$/; // 08.30-12.30
// Written with a slash (05/12/2026), with a colon (10:30:45) or with an h (08h30), a date or a time never
// reaches PHONE: those separators are not in it.

function isDateOrTime(text: string): boolean {
  return ISO_DATE.test(text) || DAY_FIRST_DATE.test(text) || TIME_RANGE.test(text);
}

export function maskPersonalData(text: string): string {
  // The e-mails first: an address can contain 8 digits (user12345678@...).
  return text
    .replaceAll(EMAIL, EMAIL_PLACEHOLDER)
    .replaceAll(PHONE, (match) => (isDateOrTime(match) ? match : PHONE_PLACEHOLDER));
}
