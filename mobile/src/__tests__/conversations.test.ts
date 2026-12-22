import {
  inboxTime,
  previewLine,
  rowLabel,
  searchConversations,
  serviceLine,
  type Conversation,
} from '@/lib/conversations';
import { totalUnread, refreshUnread } from '@/lib/chat-unread';

const row = (bookingId: string, name: string): Conversation => ({
  bookingId,
  name,
  serviceTitle: null,
  trade: { nameFr: 'Plombier', nameAr: 'سباك', nameEn: 'Plumber' },
  lastMessage: { text: 'J’arrive\n demain', mine: false, createdAt: '2027-01-01T10:00:00.000Z' },
  unreadCount: 0,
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

describe('the time of a row', () => {
  // Local times, so the result does not depend on the time zone of the machine.
  const now = new Date(2027, 0, 15, 18, 0);
  const at = (month: number, day: number, year = 2027) =>
    new Date(year, month, day, 9, 5).toISOString();

  it('is the hour today, "Hier", the weekday, then the date', () => {
    expect(inboxTime(at(0, 15), 'fr', now)).toBe('09:05');
    expect(inboxTime(at(0, 14), 'fr', now)).toBe('Hier');
    expect(inboxTime(at(0, 11), 'fr', now)).toBe('lun.');
    expect(inboxTime(at(0, 8), 'fr', now)).toContain('8');
    expect(inboxTime(at(11, 2, 2026), 'fr', now)).toContain('2026');
    expect(inboxTime('not a date', 'fr', now)).toBe('');
  });
});

describe('the texts of a row', () => {
  const now = new Date('2027-01-01T12:00:00.000Z');

  it('shows the service, else the trade in the language of the app', () => {
    expect(serviceLine(row('a', 'Sami'), 'en')).toBe('Plumber');
    expect(serviceLine({ ...row('a', 'Sami'), serviceTitle: 'Fuite' }, 'en')).toBe('Fuite');
    expect(serviceLine({ ...row('a', 'Sami'), trade: null }, 'en')).toBe('');
  });

  it('puts the last message on one line, and says when it is mine', () => {
    const item = row('a', 'Sami');
    expect(previewLine(item, 'fr')).toBe('J’arrive demain');
    expect(previewLine({ ...item, lastMessage: { ...item.lastMessage, mine: true } }, 'fr')).toBe(
      'Vous : J’arrive demain',
    );
  });

  it('reads the unread count with the name', () => {
    const item = { ...row('a', 'Sami Trabelsi'), unreadCount: 3 };
    expect(rowLabel(item, 'fr', now)).toMatch(/^3 messages non lus de Sami Trabelsi, Plombier, /);
    expect(rowLabel({ ...item, unreadCount: 0 }, 'fr', now)).toMatch(/^Sami Trabelsi, /);
  });

  it('uses the singular in French and the right plural form in Arabic', () => {
    const item = row('a', 'Sami');
    expect(rowLabel({ ...item, unreadCount: 1 }, 'fr', now)).toMatch(/^1 message non lu de Sami, /);
    expect(rowLabel({ ...item, unreadCount: 1 }, 'ar', now)).toMatch(/^رسالة غير مقروءة من Sami/);
    expect(rowLabel({ ...item, unreadCount: 2 }, 'ar', now)).toMatch(
      /^رسالتان غير مقروءتين من Sami/,
    );
    expect(rowLabel({ ...item, unreadCount: 3 }, 'ar', now)).toMatch(/^3 رسائل غير مقروءة من Sami/);
    expect(rowLabel({ ...item, unreadCount: 11 }, 'ar', now)).toMatch(
      /^11 رسالة غير مقروءة من Sami/,
    );
  });
});
