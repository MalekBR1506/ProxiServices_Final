// Removes personal data from an error report before it leaves (Sentry `beforeSend`).
// Pure, with no import. The same logic is in server/lib/monitoring/scrub-event.ts: keep the two in step.

const REMOVED = '[removed]';
const MAX_DEPTH = 25;

// A JWT (three base64url parts starting with "eyJ"), a "Bearer ..." value, an email, and a Tunisian
// phone number: 8 digits, with spaces, dots or dashes, with or without +216 / 00216. The phone
// pattern does not match next to a letter or a digit, nor at the edge of a UUID (8-4-4-4-12), so the
// ids of Sentry (event_id, trace_id, span_id, session and update ids) are never changed.
const PATTERNS: RegExp[] = [
  /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
  /(?<![0-9A-Za-z]|[0-9A-Fa-f]{4}-)(?:(?:\+|00)?216[\s.-]?)?\d(?:[\s.-]?\d){7}(?![0-9A-Za-z]|-[0-9A-Fa-f]{4})/g,
];

// A header or a field whose name says it holds a secret.
const SENSITIVE_NAME = /^(?:authorization|cookie|set-cookie)$|token|secret|password|key/i;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function scrubString(text: string): string {
  return PATTERNS.reduce((out, pattern) => out.replace(pattern, REMOVED), text);
}

function scrubValue(value: unknown, depth: number): unknown {
  if (typeof value === 'string') return scrubString(value);
  if (depth > MAX_DEPTH) return REMOVED;
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [name, item] of Object.entries(value)) {
    out[name] = SENSITIVE_NAME.test(name) ? REMOVED : scrubValue(item, depth + 1);
  }
  return out;
}

// Returns a scrubbed copy of the event, or null (drop the event) if scrubbing fails: an event that
// could not be scrubbed is never sent.
export function scrubEvent<T extends object>(event: T): T | null {
  try {
    const copy = scrubValue(event, 0);
    if (!isPlainObject(copy)) return null;
    delete copy.user;
    const request = copy.request;
    if (isPlainObject(request)) {
      delete request.cookies;
      delete request.data;
      delete request.body;
    }
    return copy as T;
  } catch {
    return null;
  }
}
