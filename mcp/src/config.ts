// Settings of the MCP server, read from the environment.
//
// PROXISERVICE_API_URL: the ProxiService API to read. Default: the local dev server. This server only
// calls GET routes of that API. It never opens the database itself, and it must never be pointed at the
// production API.
export const DEFAULT_API_URL = 'http://localhost:3000';

// The base URL of the API, without a trailing slash. A value that is not an http(s) URL is an error:
// the server refuses to start instead of calling something unexpected.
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
