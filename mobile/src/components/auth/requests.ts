import { api, ApiError } from '@/lib/api';
import { isUser, type User } from '@/lib/session';

import { authRequestErrors } from './strings';
import type { RegisterValues, Role } from './validation';

export type AuthField = keyof RegisterValues;

// The answer of POST /api/auth/login and /api/auth/register (docs/api-contract.md).
export type AuthAnswer = Readonly<{ token: string; user: User }>;

// What to show after a failed request:
//  - general: one message for the whole form, shown above the submit button;
//  - fields: a message under a field (register only: a taken email, a refused field);
//  - invalid: fields that only get the red border, because the message is the general one.
export type RequestFailure = Readonly<{
  general?: string;
  fields: Partial<Record<AuthField, string>>;
  invalid: readonly AuthField[];
}>;

// The screen the request comes from: a login has no field rules to show, a register has.
export type AuthForm = 'login' | 'register';

const FIELD_NAMES = ['name', 'email', 'phone', 'password'] as const;
const LOGIN_FIELDS: readonly AuthField[] = ['email', 'password'];

async function send(path: string, body: Record<string, unknown>): Promise<AuthAnswer> {
  const answer = await api.post<{ token?: unknown; user?: unknown }>(path, body);
  if (typeof answer.token !== 'string' || !isUser(answer.user)) {
    throw new ApiError({
      status: 200,
      code: 'INVALID_RESPONSE',
      message: 'Unexpected answer of the server',
    });
  }
  return { token: answer.token, user: answer.user };
}

export function loginRequest(email: string, password: string): Promise<AuthAnswer> {
  return send('/api/auth/login', { email: email.trim(), password });
}

// The server cleans the phone (spaces, +216) and the email (case): we send what was typed.
export function registerRequest(values: RegisterValues, role: Role): Promise<AuthAnswer> {
  return send('/api/auth/register', {
    name: values.name.trim(),
    email: values.email.trim(),
    phone: values.phone.trim(),
    password: values.password,
    role,
    // The language of the email that carries the verification code: French until the app has its
    // languages (R9).
    language: 'fr',
  });
}

// Chooses our own French text from the error code. The message of the API is English and for
// developers, so it is never shown.
export function describeFailure(error: unknown, form: AuthForm): RequestFailure {
  const general = (message: string, invalid: readonly AuthField[] = []): RequestFailure => ({
    general: message,
    fields: {},
    invalid,
  });
  if (!(error instanceof ApiError)) return general(authRequestErrors.generic);

  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return general(authRequestErrors.invalidCredentials, LOGIN_FIELDS);
    case 'ACCOUNT_SUSPENDED':
      return general(authRequestErrors.suspended);
    case 'EMAIL_TAKEN':
      return { fields: { email: authRequestErrors.emailTaken }, invalid: [] };
    case 'VALIDATION_ERROR': {
      const named = FIELD_NAMES.filter((name) => error.fields && name in error.fields);
      if (form === 'login') {
        // The login does not repeat the register rules: a generic text, and a red border on the
        // fields the server named.
        return general(
          authRequestErrors.generic,
          named.filter((name) => LOGIN_FIELDS.includes(name)),
        );
      }
      if (named.length === 0) return general(authRequestErrors.generic);
      return {
        fields: Object.fromEntries(named.map((name) => [name, authRequestErrors.field[name]])),
        invalid: [],
      };
    }
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return general(authRequestErrors.network);
    default:
      return general(authRequestErrors.generic);
  }
}
