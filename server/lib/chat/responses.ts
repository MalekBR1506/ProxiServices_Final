import { authJson } from '@/lib/auth/responses';

// 409: the booking no longer lets its parties write (or does not yet).
export function chatClosed(): Response {
  return authJson(
    {
      error: {
        code: 'CHAT_CLOSED',
        message: 'Messages can only be sent while the booking is accepted or in progress.',
      },
    },
    409,
  );
}
