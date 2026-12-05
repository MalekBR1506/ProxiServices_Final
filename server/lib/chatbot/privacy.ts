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
// false positive (a date written 2026-12-05) only costs the model a detail it does not need.
const PHONE = /(?<![\p{Nd}+])(?:(?:\+|00)?216[\s.-]?)?\p{Nd}(?:[\s.-]?\p{Nd}){7}(?![\p{Nd}])/gu;

export function maskPersonalData(text: string): string {
  // The e-mails first: an address can contain 8 digits (user12345678@...).
  return text.replaceAll(EMAIL, EMAIL_PLACEHOLDER).replaceAll(PHONE, PHONE_PLACEHOLDER);
}
