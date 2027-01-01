// Settings of the MCP server, read from the environment.
//
// PROXISERVICE_API_URL: the ProxiService API to read. Default: the local dev server. This server only
// calls GET routes of that API. It never opens the database itself, and it must never be pointed at the
// production API: getApiUrl accepts only a development host (isDevelopmentHost).
export const DEFAULT_API_URL = 'http://localhost:3000';

// The hosts of a development API: this computer (localhost, 127.x.x.x, ::1) and the private networks
// of a laptop or a phone hotspot (10.x.x.x, 172.16-31.x.x, 192.168.x.x). list_bookings sends the
// login token to the API, so any other host (the production API, a site on the internet) is refused
// unless PROXISERVICE_ALLOW_ANY_HOST=1 says so on purpose.
export function isDevelopmentHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host === '::1') return true;
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) {
    return false;
  }
  const [a, b] = parts.map(Number);
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

// The base URL of the API, without a trailing slash. A value that is not an http(s) URL, or a host that
// is not a development one (see above), is an error: the server refuses to start instead of calling
// something unexpected.
export function getApiUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.PROXISERVICE_API_URL?.trim() || DEFAULT_API_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`PROXISERVICE_API_URL is not a valid URL: ${raw}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`PROXISERVICE_API_URL must start with http:// or https://: ${raw}`);
  }
  if (!isDevelopmentHost(url.hostname) && env.PROXISERVICE_ALLOW_ANY_HOST !== '1') {
    throw new Error(
      `PROXISERVICE_API_URL must be a local or private network address (localhost, 127.0.0.1, 192.168.x.x, 10.x.x.x, 172.16-31.x.x): ${raw}. Set PROXISERVICE_ALLOW_ANY_HOST=1 only if you really need another host, never for production.`,
    );
  }
  const text = url.toString();
  return text.endsWith('/') ? text.slice(0, -1) : text;
}

// PROXISERVICE_TOKEN: the JWT of the logged-in user, needed only by list_bookings. It is read once, when
// the program starts, from the environment of that one process. It is never written to a file, a
// config, a log or an answer. Missing: null, and list_bookings answers a short message instead.
export function getToken(env: NodeJS.ProcessEnv = process.env): string | null {
  const token = env.PROXISERVICE_TOKEN?.trim();
  return token || null;
}
