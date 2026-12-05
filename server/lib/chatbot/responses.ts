import { authJson } from '@/lib/auth/responses';

// 503: the assistant can not answer now (the model is not set up, too slow or refused). The message is
// in English and for developers, and never says why: no key, no model name, no text of the client.
// TODO(M9 step 7): the keyword fallback replaces this answer with a reply of our own.
export function assistantUnavailable(): Response {
  return authJson(
    { error: { code: 'ASSISTANT_UNAVAILABLE', message: 'The assistant is not available now.' } },
    503,
  );
}

// 404: the conversation does not exist, or it belongs to somebody else. The same answer for both, so
// nobody can find out which conversation ids exist.
export function conversationNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Conversation not found.' } }, 404);
}
