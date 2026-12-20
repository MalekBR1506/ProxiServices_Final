import { searchConversations } from '@/lib/conversations';
import { totalUnread, refreshUnread } from '@/lib/chat-unread';

const row = (bookingId: string, name: string) => ({
  bookingId,
  name,
  lastMessageAt: '2027-01-01T10:00:00.000Z',
});
const items = [row('a', 'Hélène Ben Salah'), row('b', 'Sami Trabelsi'), row('c', 'سامي')];

const names = (query: string) => searchConversations(items, query).map((item) => item.name);

describe('searching the inbox by name', () => {
  it('ignores case, accents and spaces around, and keeps the order', () => {
    expect(names('  helene ')).toEqual(['Hélène Ben Salah']);
    expect(names('SA')).toEqual(['Hélène Ben Salah', 'Sami Trabelsi']);
    expect(names('سام')).toEqual(['سامي']);
  });

  it('shows everything for an empty search and nothing for an unknown name', () => {
    expect(names('')).toHaveLength(3);
    expect(names('zzz')).toEqual([]);
  });
});

describe('the unread messages of every conversation', () => {
  it('adds up the bookings', async () => {
    await refreshUnread('token', async () => ({
      items: [
        { bookingId: 'a', count: 2 },
        { bookingId: 'b', count: 1 },
      ],
    }));

    expect(totalUnread()).toBe(3);
  });
});
