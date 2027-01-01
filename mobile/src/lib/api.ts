import { getApiUrl } from './session';

// The client of the API: every call of the app to the server goes through here.
//
//   const { items } = await api.get<ProvidersPage>('/api/providers?category=plumbing');
//   const booking = await api.post<Booking>('/api/bookings', { providerId, scheduledAt, address });
//
//  - The base URL is EXPO_PUBLIC_API_URL (mobile/.env, see .env.example).
//  - JSON in and out (a FormData body is sent as multipart/form-data, for uploads:
//    api.put('/api/account/avatar', form)). The Bearer token is added when someone is logged in.
//  - A failure is always an ApiError, never a bare fetch error. The server sends
//    { error: { code, message, fields? } } (docs/api-contract.md, "Errors"). The `message` is in
//    English and for developers: the app shows its own French, Arabic or English text, chosen from
//    `code`.
//  - A 401 UNAUTHENTICATED on a request that carried the current token logs the user out (the token
//    expired or the account was deleted). The ApiError is still thrown to the caller.

// The codes of the contract come from the server. These three are made by the client, so that a
// failure that never reached the server (or that the server did not explain) has a code too.
export type ClientErrorCode = 'NETWORK_ERROR' | 'NO_API_URL' | 'INVALID_RESPONSE';

export class ApiError extends Error {
  // The HTTP status, or 0 when there was no answer (NETWORK_ERROR, NO_API_URL).
  readonly status: number;
  // A code of docs/api-contract.md (VALIDATION_ERROR, UNAUTHENTICATED, FORBIDDEN...) or a ClientErrorCode.
  readonly code: string;
  // Only for VALIDATION_ERROR: the problem of each field, { email: 'Must be a valid email address' }.
  readonly fields?: Record<string, string>;
  // Only for a NETWORK_ERROR in a development build: the URL that could not be reached, to read it
  // on the phone. Never set in production.
  readonly url?: string;

  constructor(details: {
    status: number;
    code: string;
    message: string;
    fields?: Record<string, string>;
    url?: string;
  }) {
    super(details.message);
    this.name = 'ApiError';
    this.status = details.status;
    this.code = details.code;
    this.fields = details.fields;
    this.url = details.url;
  }
}

// How the client learns about the login without importing React: lib/auth.tsx registers it.
type ApiBridge = {
  // The token of the logged-in user right now, or null.
  getToken: () => string | null;
  // Called when the server refuses the current token. It logs the user out.
  onUnauthorized: () => void;
};

let bridge: ApiBridge | null = null;

export function configureApi(next: ApiBridge | null): void {
  bridge = next;
}

export type ApiMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export type ApiOptions = {
  method?: ApiMethod;
  // Sent as JSON, or as multipart/form-data when it is a FormData (an upload).
  body?: unknown;
  // To cancel a call (for example when a screen closes). A cancelled call throws the AbortError.
  signal?: AbortSignal;
};

function isStringRecord(value: unknown): value is Record<string, string> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every((item) => typeof item === 'string')
  );
}

// The error of the contract: { error: { code, message, fields? } }, or null for anything else.
function readContractError(data: unknown, status: number): ApiError | null {
  if (typeof data !== 'object' || data === null) return null;
  const error = (data as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return null;
  const { code, message, fields } = error as Record<string, unknown>;
  if (typeof code !== 'string' || typeof message !== 'string') return null;
  return new ApiError({
    status,
    code,
    message,
    fields: isStringRecord(fields) ? fields : undefined,
  });
}

async function request<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  const apiUrl = getApiUrl();
  if (!apiUrl) {
    throw new ApiError({
      status: 0,
      code: 'NO_API_URL',
      message: 'EXPO_PUBLIC_API_URL is not set (mobile/.env)',
    });
  }

  const token = bridge?.getToken() ?? null;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  // A FormData gets its Content-Type (with the boundary) from fetch itself.
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  const url = `${apiUrl}${path.startsWith('/') ? path : `/${path}`}`;
  let response: Response;
  let text: string;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body:
        options.body === undefined
          ? undefined
          : isForm
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      signal: options.signal,
    });
    text = await response.text();
  } catch (error) {
    if (options.signal?.aborted) throw error;
    // Development only: the URL and the reason, to find out why the phone can not reach the server.
    if (__DEV__) {
      console.warn(
        `[api] NETWORK_ERROR ${options.method ?? 'GET'} ${url}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'The server could not be reached',
      url: __DEV__ ? url : undefined,
    });
  }

  let data: unknown;
  let validJson = true;
  if (text !== '') {
    try {
      data = JSON.parse(text);
    } catch {
      validJson = false;
    }
  }

  if (response.ok) {
    if (!validJson) {
      throw new ApiError({
        status: response.status,
        code: 'INVALID_RESPONSE',
        message: 'The server answer is not valid JSON',
      });
    }
    return data as T;
  }

  const error =
    (validJson ? readContractError(data, response.status) : null) ??
    new ApiError({
      status: response.status,
      code: 'INVALID_RESPONSE',
      message: `HTTP ${response.status}`,
    });

  // Only a refused token logs out: a 401 INVALID_CREDENTIALS (wrong password at login) must not, and
  // neither must a 401 for a token that is no longer the current one (a late answer after a new login).
  if (
    response.status === 401 &&
    error.code === 'UNAUTHENTICATED' &&
    token !== null &&
    bridge?.getToken() === token
  ) {
    bridge.onUnauthorized();
  }
  throw error;
}

// The address of a file the server stores (a profile photo). In development the server gives a path
// without a host ("/api/uploads/avatars/<name>.jpg", server/lib/storage.ts): it is loaded from the
// API address of the app, so a photo keeps working when the laptop gets another address. A full URL
// (Vercel Blob in production) is used as it is.
export function mediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (!url.startsWith('/') || url.startsWith('//')) return url;
  const apiUrl = getApiUrl();
  return apiUrl ? `${apiUrl}${url}` : url;
}

type Extra = Omit<ApiOptions, 'method' | 'body'>;

export const api = Object.assign(request, {
  get: <T = unknown>(path: string, extra?: Extra) => request<T>(path, { ...extra, method: 'GET' }),
  post: <T = unknown>(path: string, body?: unknown, extra?: Extra) =>
    request<T>(path, { ...extra, method: 'POST', body }),
  patch: <T = unknown>(path: string, body?: unknown, extra?: Extra) =>
    request<T>(path, { ...extra, method: 'PATCH', body }),
  put: <T = unknown>(path: string, body?: unknown, extra?: Extra) =>
    request<T>(path, { ...extra, method: 'PUT', body }),
  delete: <T = unknown>(path: string, extra?: Extra) =>
    request<T>(path, { ...extra, method: 'DELETE' }),
});
