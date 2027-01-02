import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { giveReportResponse } from '@/lib/reports/response';
import {
  internalError,
  reportNotFound,
  responseAlreadySent,
  responseWindowClosed,
  withNoStore,
} from '@/lib/reports/responses';
import { caseReportIdSchema, reportResponseSchema } from '@/lib/validation/dispute';

// Client or provider route: give your version of a report made about you. Body { text, photos? } (at
// most 3 urls). Only the other person of the booking than the author of the report can answer, once,
// within 48 hours of the creation of the report. Answers 201 { response }, 404 NOT_FOUND (no such
// report, or it is not about the caller: the same answer), 409 RESPONSE_ALREADY_SENT, 409
// RESPONSE_WINDOW_CLOSED or 400. See docs/api-contract.md, "Report response".
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = caseReportIdSchema.safeParse((await context.params).id);
  if (!id.success) return withNoStore(reportNotFound());

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);
  const parsed = reportResponseSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  let result;
  try {
    result = await giveReportResponse(auth.user.id, id.data, parsed.data);
  } catch (error) {
    console.error('reports: the response failed', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return withNoStore(internalError());
  }
  switch (result.kind) {
    case 'created':
      return withNoStore(authJson({ response: result.response }, 201));
    case 'not-found':
      return withNoStore(reportNotFound());
    case 'already-sent':
      return withNoStore(responseAlreadySent());
    case 'closed':
      return withNoStore(responseWindowClosed());
  }
}
