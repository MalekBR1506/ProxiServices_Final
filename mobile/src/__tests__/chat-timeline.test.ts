import type { ChatMessage } from '@/lib/chat';
import { chatRows, dayLabel, readIds } from '@/lib/chat-timeline';

// Local times, so the result does not depend on the time zone of the machine.
const now = new Date(2027, 0, 15, 18, 0);
const message = (id: string, senderId: string, day: number, readAt: string | null = null) =>
  ({
    id,
    senderId,
    text: id,
    createdAt: new Date(2027, 0, day, 10, 0).toISOString(),
    readAt,
  }) satisfies ChatMessage;

describe('the date separators', () => {
  it('says today, yesterday, then the day and the date', () => {
    const at = (day: number, year = 2027) => new Date(year, 0, day, 9).toISOString();
    expect(dayLabel(at(15), 'fr', now)).toBe('Aujourd’hui');
    expect(dayLabel(at(14), 'fr', now)).toBe('Hier');
    expect(dayLabel(at(11), 'fr', now)).toBe('lundi 11 janvier');
    expect(dayLabel(at(15, 2026), 'fr', now)).toContain('2026');
    expect(dayLabel('not a date', 'fr', now)).toBe('');
  });

  it('separates the days and groups the messages of the same person', () => {
    const rows = chatRows(
      [message('a', 'me', 14), message('b', 'me', 14), message('c', 'me', 15)],
      'fr',
      now,
    );

    expect(rows.map((row) => (row.kind === 'day' ? row.label : [row.key, row.grouped]))).toEqual([
      'Hier',
      ['a', false],
      ['b', true],
      'Aujourd’hui',
      // Same person, but another day.
      ['c', false],
    ]);
  });

  it('does not group the messages of two people', () => {
    const rows = chatRows([message('a', 'me', 15), message('b', 'them', 15)], 'fr', now);

    expect(rows.at(-1)).toMatchObject({ key: 'b', grouped: false });
  });
});

describe('the ticks', () => {
  const messages = [
    message('a', 'me', 15),
    message('b', 'them', 15),
    message('c', 'me', 15),
    message('d', 'me', 15),
  ];

  it('marks as read mine up to the last one seen, and no other', () => {
    const read = readIds(messages, 'me', { id: 'c', readAt: now.toISOString() });

    expect([...read]).toEqual(['a', 'c']);
  });

  it('keeps the read ones the list already knows', () => {
    const read = readIds([message('a', 'me', 15, now.toISOString()), messages[3]], 'me', null);

    expect([...read]).toEqual(['a']);
  });
});
