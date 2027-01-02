import {
  chatRead,
  refreshUnread,
  subscribeChatRead,
  subscribeUnread,
  totalUnread,
  unreadCount,
  type UnreadAnswer,
} from '@/lib/chat-unread';

const answer = (count: number): UnreadAnswer => ({ items: [{ bookingId: 'b1', count }] });

describe('unread messages store', () => {
  it('keeps the counts and tells the buttons', async () => {
    const listener = jest.fn();
    const stop = subscribeUnread(listener);
    await refreshUnread('token-a', async () => answer(2));
    expect(unreadCount('b1')).toBe(2);
    expect(unreadCount('other')).toBe(0);
    expect(listener).toHaveBeenCalled();
    stop();
  });

  it('makes one request for several buttons', async () => {
    const fetcher = jest.fn(async () => answer(1));
    await Promise.all([refreshUnread('token-b', fetcher), refreshUnread('token-b', fetcher)]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('keeps the numbers when the request fails', async () => {
    await refreshUnread('token-c', async () => answer(4));
    await refreshUnread('token-c', () => Promise.reject(new Error('offline')));
    expect(unreadCount('b1')).toBe(4);
  });

  it('forgets the counts of another login at once', async () => {
    await refreshUnread('token-d', async () => answer(5));
    const next = refreshUnread('token-e', async () => ({ items: [] }));
    expect(unreadCount('b1')).toBe(0);
    await next;
  });

  it('clears a chat that was read, and drops an answer asked for before', async () => {
    const read = jest.fn();
    const stop = subscribeChatRead(read);
    await refreshUnread('token-f', async () => answer(3));
    let late: (value: UnreadAnswer) => void = () => {};
    const slow = refreshUnread('token-f', () => new Promise((resolve) => (late = resolve)));

    chatRead('b1');
    late(answer(3));
    await slow;

    expect(unreadCount('b1')).toBe(0);
    expect(read).toHaveBeenCalledTimes(1);
    stop();
  });

  it('lowers the total of the badge when a chat is read', async () => {
    await refreshUnread('token-g', async () => ({
      items: [
        { bookingId: 'x1', count: 2 },
        { bookingId: 'x2', count: 3 },
      ],
    }));
    expect(totalUnread()).toBe(5);

    chatRead('x1');

    expect(totalUnread()).toBe(3);
  });
});
