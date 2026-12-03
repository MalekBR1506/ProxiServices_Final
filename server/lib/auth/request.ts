import { validationErrorResponse } from '../api-error';

type JsonObject = Record<string, unknown>;

// Reads the body of a request that must be a JSON object. Shared by the auth routes.
// When it is not, `response` is the 400 to send back (contract shape, with the problem in
// `fields.body`): a body that is empty or not valid JSON, or JSON that is not an object (a list, a
// string, a number, null...). Zod would report that last case under the name "query", which would be
// confusing for a body.
export async function readJsonObject(
  request: Request,
): Promise<{ ok: true; body: JsonObject } | { ok: false; response: Response }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: validationErrorResponse({ body: 'Must be valid JSON' }) };
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, response: validationErrorResponse({ body: 'Must be a JSON object' }) };
  }
  return { ok: true, body: body as JsonObject };
}
