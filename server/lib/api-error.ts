import type { ZodError } from 'zod';

// Error shape from docs/api-contract.md: { error: { code, message, fields? } }.
export function validationErrorResponse(fields: Record<string, string>): Response {
  return Response.json(
    { error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', fields } },
    { status: 400 },
  );
}

// One message per field: the first problem found for that field.
export function validationError(error: ZodError): Response {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const name = issue.path.join('.') || 'query';
    fields[name] ??= issue.message;
  }
  return validationErrorResponse(fields);
}
