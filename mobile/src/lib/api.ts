// Minimal client of the ProxiService API: GET requests to EXPO_PUBLIC_API_URL (mobile/.env, for
// example http://192.168.1.20:3000 with Expo Go on a phone). The login token (Bearer header) is added
// with the auth (M7); until then only public routes can be called.

const TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  readonly status: number | null;
  // The `error.code` of the API (docs/api-contract.md), or NETWORK_ERROR, TIMEOUT, NO_API_URL.
  readonly code: string;

  constructor(message: string, status: number | null, code: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function buildUrl(base: string | undefined, path: string): string {
  if (!base) {
    throw new ApiError(
      'EXPO_PUBLIC_API_URL is not set: copy mobile/.env.example to mobile/.env.',
      null,
      'NO_API_URL',
    );
  }
  return `${base.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

async function errorOf(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as { error?: { code?: string; message?: string } };
    return new ApiError(
      body.error?.message ?? `HTTP ${response.status}`,
      response.status,
      body.error?.code ?? 'HTTP_ERROR',
    );
  } catch {
    return new ApiError(`HTTP ${response.status}`, response.status, 'HTTP_ERROR');
  }
}

export async function apiGet<T>(path: string, options: { signal?: AbortSignal } = {}): Promise<T> {
  const url = buildUrl(process.env.EXPO_PUBLIC_API_URL, path);
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  options.signal?.addEventListener('abort', () => controller.abort());

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw await errorOf(response);
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      timedOut ? 'The request took too long.' : 'The server can not be reached.',
      null,
      timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timer);
  }
}
