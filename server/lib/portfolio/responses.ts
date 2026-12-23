import { authJson } from '@/lib/auth/responses';

// Answers of the portfolio routes, in the contract shape { error: { code, message } }, all `no-store`.

// 404: no such post, a post of a provider who is not public, or a comment that is gone. The same
// answer for all of them.
export function postNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Post not found.' } }, 404);
}

export function commentNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Comment not found.' } }, 404);
}

// 403: the caller may not change this post or comment.
export function notYours(): Response {
  return authJson({ error: { code: 'FORBIDDEN', message: 'Not allowed on this item.' } }, 403);
}

// 403: only an APPROVED provider can publish.
export function providerNotApproved(): Response {
  return authJson(
    { error: { code: 'FORBIDDEN', message: 'Your profile must be approved to publish.' } },
    403,
  );
}

// 429: too many comments in a short time.
export function tooManyComments(): Response {
  const response = authJson(
    { error: { code: 'RATE_LIMITED', message: 'Too many comments, try again in a moment.' } },
    429,
  );
  response.headers.set('Retry-After', '60');
  return response;
}
