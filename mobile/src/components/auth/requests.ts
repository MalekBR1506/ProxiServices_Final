import { api, ApiError } from '@/lib/api';
import { isUser, type User } from '@/lib/session';

import { authRequestErrors } from './strings';
import type { RegisterValues, Role } from './validation';

export type AuthField = keyof RegisterValues;

// The answer of POST /api/auth/login and /api/auth/register (docs/api-contract.md).
export type AuthAnswer = Readonly<{ token: string; user: User }>;

// What to show after a failed request: one message for the whole form and/or one under each field.
export type RequestFailure = Readonly<{
  general?: string;
  fields: Partial<Record<AuthField, string>>;
}>;

const FIELD_NAMES = ['name', 'email', 'phone', 'password'] as const;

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
  });
}

// Chooses our own French text from the error code. The message of the API is English and for
// developers, so it is never shown.
export function describeFailure(error: unknown): RequestFailure {
  if (!(error instanceof ApiError)) return { general: authRequestErrors.generic, fields: {} };

  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return { general: authRequestErrors.invalidCredentials, fields: {} };
    case 'EMAIL_TAKEN':
      return { fields: { email: authRequestErrors.emailTaken } };
    case 'VALIDATION_ERROR': {
      const fields: Partial<Record<AuthField, string>> = {};
      for (const name of FIELD_NAMES) {
        if (error.fields && name in error.fields) fields[name] = authRequestErrors.field[name];
      }
      return Object.keys(fields).length > 0
        ? { fields }
        : { general: authRequestErrors.generic, fields: {} };
    }
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return { general: authRequestErrors.network, fields: {} };
    default:
      return { general: authRequestErrors.generic, fields: {} };
  }
}
