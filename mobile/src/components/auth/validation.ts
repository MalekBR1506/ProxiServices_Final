// Client-side checks of the register form. They mirror the server rules (server/lib/validation/auth.ts
// and docs/api-contract.md, "Register") so a mistake is shown before the request. The server stays the
// judge: it checks everything again. Each function returns an error code (the text is chosen by the
// screen, in strings.ts) or null when the value is fine.

export type Role = 'CLIENT' | 'PROVIDER';

export const NAME_MIN = 2;
export const NAME_MAX = 60;
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX_BYTES = 72;

export type NameError = 'required' | 'tooShort' | 'tooLong';
export type EmailError = 'required' | 'tooLong' | 'invalid';
export type PhoneError = 'required' | 'invalid';
export type PasswordError = 'required' | 'tooShort' | 'noLetter' | 'noDigit' | 'tooLong';

export type RegisterValues = Readonly<{
  name: string;
  email: string;
  phone: string;
  password: string;
}>;

export type RegisterErrors = Readonly<{
  name: NameError | null;
  email: EmailError | null;
  phone: PhoneError | null;
  password: PasswordError | null;
}>;

// Same pattern as the email check of the server (zod): no spaces, one @, a domain with a dot.
const EMAIL_PATTERN =
  /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

// 8 digits starting with 2 to 9, with or without +216.
const PHONE_PATTERN = /^(\+216)?[2-9]\d{7}$/;

// Spaces, dots and dashes are allowed in a phone number and ignored.
export function compactPhone(value: string): string {
  return value.replaceAll(/[\s.-]/g, '');
}

// bcrypt only reads the first 72 bytes of a password, so the limit is in bytes: a letter with an
// accent or an Arabic letter counts for 2.
export function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function validateName(value: string): NameError | null {
  const length = value.trim().length;
  if (length === 0) return 'required';
  if (length < NAME_MIN) return 'tooShort';
  if (length > NAME_MAX) return 'tooLong';
  return null;
}

export function validateEmail(value: string): EmailError | null {
  const email = value.trim();
  if (email.length === 0) return 'required';
  if (email.length > EMAIL_MAX) return 'tooLong';
  return EMAIL_PATTERN.test(email) ? null : 'invalid';
}

export function validatePhone(value: string): PhoneError | null {
  const phone = compactPhone(value);
  if (phone.length === 0) return 'required';
  return PHONE_PATTERN.test(phone) ? null : 'invalid';
}

// The password is not trimmed: spaces are part of it.
export function validatePassword(value: string): PasswordError | null {
  if (value.length === 0) return 'required';
  if (value.length < PASSWORD_MIN) return 'tooShort';
  if (!/\p{L}/u.test(value)) return 'noLetter';
  if (!/\p{Nd}/u.test(value)) return 'noDigit';
  if (byteLength(value) > PASSWORD_MAX_BYTES) return 'tooLong';
  return null;
}

export function validateRegister(values: RegisterValues): RegisterErrors {
  return {
    name: validateName(values.name),
    email: validateEmail(values.email),
    phone: validatePhone(values.phone),
    password: validatePassword(values.password),
  };
}

export function hasErrors(errors: RegisterErrors): boolean {
  return Object.values(errors).some((error) => error !== null);
}

// Number of filled segments of the strength bar (0 to 4), for the "new password" field.
//  - 0: nothing typed.
//  - 1: the server would refuse it (too short, or no letter or no digit, or too long).
//  - 2: accepted by the server.
//  - 3: and at least 12 characters, or 4: and mixed case or a symbol too (one point each).
export type PasswordStrength = 0 | 1 | 2 | 3 | 4;

export function passwordStrength(value: string): PasswordStrength {
  if (value.length === 0) return 0;
  if (validatePassword(value) !== null) return 1;
  const long = value.length >= 12;
  const varied =
    (/\p{Lu}/u.test(value) && /\p{Ll}/u.test(value)) || /[^\p{L}\p{Nd}\s]/u.test(value);
  return (2 + (long ? 1 : 0) + (varied ? 1 : 0)) as PasswordStrength;
}
