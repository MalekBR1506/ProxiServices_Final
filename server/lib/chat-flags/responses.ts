import { authJson } from '@/lib/auth/responses';

// Error answers of the chat flag routes, in the contract shape { error: { code, message } }. Every answer
// is `no-store`: a flag holds what a user wrote about an answer.

export { withNoStore } from '@/lib/admin/responses';

// 404: the answer does not exist, or it is not in a conversation of the caller. The same answer for both.
export function answerNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Answer not found.' } }, 404);
}

// 404: the flag does not exist.
export function flagNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Flag not found.' } }, 404);
}

// 409: the caller already flagged this answer (one flag for each user and each answer).
export function alreadyFlagged(): Response {
  return authJson(
    { error: { code: 'ALREADY_FLAGGED', message: 'You already flagged this answer.' } },
    409,
  );
}

// 409: the flag is already REVIEWED.
export function flagAlreadyReviewed(): Response {
  return authJson(
    { error: { code: 'INVALID_TRANSITION', message: 'This flag is already reviewed.' } },
    409,
  );
}

export function internalError(): Response {
  return authJson({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } }, 500);
}
