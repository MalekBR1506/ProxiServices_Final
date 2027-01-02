import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreate = vi.hoisted(() => vi.fn());

vi.mock('@/lib/auth', () => ({
  requireUser: vi.fn(async () => ({ user: { id: 'user-flag-limit', role: 'CLIENT' } })),
}));
vi.mock('@/lib/chat-flags/flags', () => ({ createChatFlag: mockCreate }));

import { POST } from '@/app/api/chat/flags/route';
import { CHAT_FLAG_LIMIT } from '@/lib/chat-flags/limit';

function request(): Request {
  return new Request('http://localhost/api/chat/flags', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messageId: 'm1', reason: 'WRONG' }),
  });
}

describe('POST /api/chat/flags rate limit', () => {
  beforeEach(() => {
    mockCreate.mockReset();
    mockCreate.mockResolvedValue({ kind: 'answer_not_found' });
  });

  it('answers 429 with Retry-After after the limit, before reading the body or the database', async () => {
    for (let i = 0; i < CHAT_FLAG_LIMIT.limit; i += 1) {
      await POST(request());
    }
    const calls = mockCreate.mock.calls.length;
    const refused = await POST(request());
    expect(refused.status).toBe(429);
    expect(refused.headers.get('Retry-After')).not.toBeNull();
    expect((await refused.json()).error.code).toBe('RATE_LIMITED');
    expect(mockCreate.mock.calls.length).toBe(calls);
  });
});
