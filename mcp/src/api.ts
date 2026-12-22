// The only way this server talks to the ProxiService API. It sends GET requests and nothing else: there
// is no method parameter, so a tool can not write, even by mistake.

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type ApiResult =
  | { ok: true; status: number; data: unknown }
  | { ok: false; status: number; code: string | null; message: string };

export type Query = Record<string, string | number | undefined>;

export interface ApiClient {
  readonly baseUrl: string;
  /** GET `path` (it starts with /api/). `token` is sent as a Bearer header when given. */
  get(path: string, options?: { query?: Query; token?: string }): Promise<ApiResult>;
}

// Ten seconds: the local API answers in well under a second, so a longer wait means it is stuck.
export const REQUEST_TIMEOUT_MS = 10_000;

export function createApiClient(baseUrl: string, fetchImpl: FetchLike = fetch): ApiClient {
  return {
    baseUrl,
    async get(path, options = {}) {
      if (!path.startsWith('/api/')) {
        throw new Error(`Only /api/ paths can be read: ${path}`);
      }
      const url = new URL(baseUrl + path);
      for (const [key, value] of Object.entries(options.query ?? {})) {
        if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
      }

      const headers: Record<string, string> = { Accept: 'application/json' };
      if (options.token) headers.Authorization = `Bearer ${options.token}`;

      let response: Response;
      try {
        response = await fetchImpl(url.toString(), {
          method: 'GET',
          headers,
          // Never follow a redirect: the token must only ever go to PROXISERVICE_API_URL.
          redirect: 'error',
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch {
        // The error of fetch is not shown: it can be long, and it is not useful to the user.
        return {
          ok: false,
          status: 0,
          code: 'UNREACHABLE',
          message: `Could not reach the ProxiService API at ${baseUrl}. Is the server started?`,
        };
      }

      const data = await readJson(response);
      if (response.ok) return { ok: true, status: response.status, data };
      return { ok: false, status: response.status, ...readError(data, response.status) };
    },
  };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

// The API answers errors as { error: { code, message } } (docs/api-contract.md, "Errors").
function readError(data: unknown, status: number): { code: string | null; message: string } {
  const error = isRecord(data) && isRecord(data.error) ? data.error : null;
  const code = typeof error?.code === 'string' ? error.code : null;
  const message =
    typeof error?.message === 'string' ? error.message : `The API answered HTTP ${status}.`;
  return { code, message };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
