import { authJson } from '@/lib/auth/responses';

// 404: the conversation does not exist, or it belongs to somebody else. The same answer for both, so
// nobody can find out which conversation ids exist.
export function conversationNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Conversation not found.' } }, 404);
}
