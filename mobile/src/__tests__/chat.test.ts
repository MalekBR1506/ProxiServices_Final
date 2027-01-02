import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  appendMessages,
  bubbleAccessibilityLabel,
  canOpenChat,
  CHAT_POLL_MS,
  createPoller,
  hasUnreadFrom,
  messageAccessibilityLabel,
  isRtlText,
  MESSAGE_MAX,
  messagesPath,
  readMessagesPath,
  removeMessage,
  messageTime,
  messageToSend,
  partnerName,
  needsConfirmation,
  quickReplies,
  readOnlyText,
  seenAt,
  seenText,
  shouldPingTyping,
  TYPING_PING_MS,
  type ChatBooking,
  type ChatMessage,
} from '@/lib/chat';

const booking: ChatBooking = {
  id: 'b1',
  status: 'ACCEPTED',
  client: { name: 'Leila Karoui' },
  provider: { name: 'Sami Trabelsi' },
};

const message = (id: string): ChatMessage => ({
  id,
  senderId: 'u1',
  text: `Texte ${id}`,
  createdAt: new Date(2026, 11, 18, 9, 5).toISOString(),
  readAt: null,
});

// "Now": 18 December 2026, 14:00 on the phone.
const NOW = new Date(2026, 11, 18, 14, 0);

describe('paths and names', () => {
  it('builds the path of the messages', () => {
    expect(messagesPath('a/b')).toBe('/api/bookings/a%2Fb/messages');
  });
  it('shows the other person', () => {
    expect(partnerName(booking, 'CLIENT')).toBe('Sami Trabelsi');
    expect(partnerName(booking, 'PROVIDER')).toBe('Leila Karoui');
  });
});

describe('messageToSend', () => {
  it('trims the text', () => {
    expect(messageToSend('  Bonjour \n')).toBe('Bonjour');
  });
  it('refuses nothing, spaces and a text that is too long', () => {
    expect(messageToSend('')).toBeNull();
    expect(messageToSend('   ')).toBeNull();
    expect(messageToSend('a'.repeat(MESSAGE_MAX + 1))).toBeNull();
    expect(messageToSend('a'.repeat(MESSAGE_MAX))).not.toBeNull();
  });
});

describe('readOnlyText', () => {
  it.each([
    ['PENDING', 'acceptée'],
    ['DECLINED', 'refusée'],
    ['CANCELLED', 'annulée'],
    ['COMPLETED', 'terminée'],
    ['ACCEPTED', 'lecture seule'],
  ] as const)('%s says %s', (status, word) => {
    expect(readOnlyText(status)).toContain(word);
  });
});

describe('isRtlText', () => {
  it.each(['مرحبا', '  123 مرحبا', 'نجي غدوة at 9', '🙂 سلام'])('%s is right to left', (text) => {
    expect(isRtlText(text)).toBe(true);
  });
  it.each(['Bonjour', 'Étage 2, مرحبا', 'n7eb plombier', '123', '🙂', ''])(
    '%s is left to right',
    (text) => {
      expect(isRtlText(text)).toBe(false);
    },
  );
});

describe('messageTime', () => {
  it('is only the time today', () => {
    expect(messageTime(new Date(2026, 11, 18, 9, 5).toISOString(), NOW)).toBe('09:05');
  });
  it('adds the day for another day, and the year for another year', () => {
    expect(messageTime(new Date(2026, 11, 4, 23, 50).toISOString(), NOW)).toBe('4 déc. 23:50');
    expect(messageTime(new Date(2025, 0, 2, 8, 0).toISOString(), NOW)).toBe('2 janv. 2025 08:00');
  });
  it('is empty for a bad date', () => {
    expect(messageTime('nope', NOW)).toBe('');
  });
});

describe('appendMessages', () => {
  it('adds without a duplicate', () => {
    const next = appendMessages([message('a')], [message('a'), message('b')]);
    expect(next.map((entry) => entry.id)).toEqual(['a', 'b']);
  });
});

describe('replies', () => {
  const quoted = { id: 'a', senderId: 'u2', text: 'Texte a' };

  it('keeps the quote of an answer when messages are merged', () => {
    const answer = { ...message('b'), replyTo: quoted };
    const next = appendMessages([message('a')], [answer]);
    expect(next[1].replyTo).toEqual(quoted);
  });

  it('removes a message and the quote of it in the answers, and leaves the others', () => {
    const answer = { ...message('b'), replyTo: quoted };
    const other = { ...message('c'), replyTo: { ...quoted, id: 'z' } };
    const next = removeMessage([message('a'), answer, other], 'a');
    expect(next.map((entry) => entry.id)).toEqual(['b', 'c']);
    expect(next[0].replyTo).toBeNull();
    expect(next[1].replyTo?.id).toBe('z');
  });
});

describe('bubbleAccessibilityLabel', () => {
  it('says who wrote it', () => {
    expect(bubbleAccessibilityLabel(message('a'), true, 'Sami', NOW)).toBe('Vous, 09:05 : Texte a');
    expect(bubbleAccessibilityLabel(message('a'), false, 'Sami', NOW)).toBe(
      'Sami, 09:05 : Texte a',
    );
  });
});

describe('canOpenChat', () => {
  it.each(['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'] as const)('is open for %s', (status) => {
    expect(canOpenChat({ status })).toBe(true);
  });
  it.each(['PENDING', 'DECLINED'] as const)('has no chat for %s', (status) => {
    expect(canOpenChat({ status, acceptedAt: null })).toBe(false);
  });
  it('keeps the history of a booking cancelled after it was accepted', () => {
    expect(canOpenChat({ status: 'CANCELLED', acceptedAt: '2026-12-01T09:00:00.000Z' })).toBe(true);
    expect(canOpenChat({ status: 'CANCELLED', acceptedAt: null })).toBe(false);
    expect(canOpenChat({ status: 'CANCELLED' })).toBe(false);
  });
  it('says who the button writes to', () => {
    expect(messageAccessibilityLabel('Sami')).toBe('Envoyer un message à Sami');
  });
});

describe('unread messages', () => {
  it('says how many are unread on the button', () => {
    expect(messageAccessibilityLabel('Sami', 0)).toBe('Envoyer un message à Sami');
    expect(messageAccessibilityLabel('Sami', 1)).toBe(
      'Envoyer un message à Sami, 1 message non lu',
    );
    expect(messageAccessibilityLabel('Sami', 3)).toBe(
      'Envoyer un message à Sami, 3 messages non lus',
    );
  });

  it('marks a chat as read at its own address', () => {
    expect(readMessagesPath('b1')).toBe('/api/bookings/b1/messages/read');
  });
});

describe('new messages', () => {
  const at = (id: string, createdAt: string): ChatMessage => ({ ...message(id), createdAt });

  it('asks only for the newer ones', () => {
    expect(messagesPath('b1', 'm1')).toBe('/api/bookings/b1/messages?after=m1');
  });

  it('keeps the order of the server when an older message arrives after mine', () => {
    const mine = at('m2', '2026-12-18T09:00:02.000Z');
    const theirs = at('m1', '2026-12-18T09:00:01.000Z');
    expect(appendMessages([mine], [theirs, mine]).map((item) => item.id)).toEqual(['m1', 'm2']);
  });

  it('knows when the other person wrote something unread', () => {
    expect(hasUnreadFrom([message('m1')], 'u1')).toBe(false);
    expect(hasUnreadFrom([message('m1')], 'u2')).toBe(true);
    expect(hasUnreadFrom([{ ...message('m1'), readAt: '2026-12-18T09:00:00.000Z' }], 'u2')).toBe(
      false,
    );
  });
});

describe('the automatic refresh', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('checks at once, then every 5 s, until it is stopped', async () => {
    const check = jest.fn(async () => {});
    const poller = createPoller(check);
    poller.start();
    expect(check).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS * 2);
    expect(check).toHaveBeenCalledTimes(3);

    poller.stop();
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS * 3);
    expect(check).toHaveBeenCalledTimes(3);
  });

  it('never runs two checks at once, and cancels the running one when stopped', async () => {
    const signals: AbortSignal[] = [];
    const poller = createPoller((signal) => {
      signals.push(signal);
      return new Promise<void>(() => {});
    });
    poller.start();
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS * 2);
    expect(signals).toHaveLength(1);
    poller.stop();
    expect(signals[0].aborted).toBe(true);
  });

  it('goes on after a check that failed', async () => {
    const check = jest.fn(() => Promise.reject(new Error('offline')));
    const poller = createPoller(check);
    poller.start();
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS);
    expect(check).toHaveBeenCalledTimes(2);
    poller.stop();
  });
});

describe('"Vu" under the last message', () => {
  const sent = (id: string, senderId: string) => ({ ...message(id), senderId });
  const readAt = '2026-12-10T14:32:00';

  it('shows when my last message was read', () => {
    const chat = [sent('1', 'other'), sent('2', 'me')];

    expect(seenAt(chat, 'me', { id: '2', readAt })).toBe(readAt);
  });

  it('shows nothing before it is read, even if an older one was', () => {
    const chat = [sent('1', 'me'), sent('2', 'me')];

    expect(seenAt(chat, 'me', null)).toBeNull();
    expect(seenAt(chat, 'me', { id: '1', readAt })).toBeNull();
    expect(seenAt([], 'me', null)).toBeNull();
  });

  it('shows nothing after a reply', () => {
    const chat = [sent('1', 'me'), sent('2', 'other')];

    expect(seenAt(chat, 'me', { id: '1', readAt })).toBeNull();
  });

  it('adds the time, and the date on another day', () => {
    const sameDay = new Date('2026-12-10T18:00:00');
    const later = new Date('2026-12-12T09:00:00');

    expect(seenText(readAt, false, sameDay, 'fr')).toBe('Vu');
    expect(seenText(readAt, true, sameDay, 'fr')).toBe('Vu à 14:32');
    expect(seenText(readAt, true, later, 'fr')).toMatch(/^Vu le 10 déc\.? à 14:32$/);
  });

  it('is written in the three languages, with one key for the other day', () => {
    const sameDay = new Date('2026-12-10T18:00:00');
    const later = new Date('2026-12-12T09:00:00');

    expect(seenText(readAt, false, sameDay, 'en')).toBe('Seen');
    expect(seenText(readAt, true, sameDay, 'en')).toBe('Seen at 14:32');
    expect(seenText(readAt, true, later, 'en')).toMatch(/^Seen on .*10.* at 14:32$/);
    expect(seenText(readAt, false, sameDay, 'ar')).toBe(ar.chat.seen);
    expect(seenText(readAt, true, later, 'ar')).toContain('14:32');
    for (const dictionary of [fr, en, ar]) {
      expect(dictionary.chat.seenOn).toContain('{{date}}');
      expect(dictionary.chat.seenOn).toContain('{{time}}');
      expect(dictionary.chat.typing).not.toBe('');
    }
  });
});

describe('the typing signal', () => {
  it('is sent at most every 3 seconds, and not for an empty input', () => {
    expect(TYPING_PING_MS).toBe(3000);
    expect(shouldPingTyping('Bon', 0, 10_000)).toBe(true);
    expect(shouldPingTyping('Bonj', 10_000, 12_999)).toBe(false);
    expect(shouldPingTyping('Bonjo', 10_000, 13_000)).toBe(true);
    expect(shouldPingTyping('   ', 0, 10_000)).toBe(false);
  });
});

describe('the quick replies', () => {
  it('gives the provider their four messages', () => {
    expect(quickReplies('PROVIDER')).toEqual([
      "J'arrive dans 10 min",
      'Je suis devant la porte',
      'Je suis en retard de 15 min',
      "C'est terminé",
    ]);
  });

  it('gives the client their three messages', () => {
    expect(quickReplies('CLIENT')).toEqual([
      'Je suis là',
      "Sonnez à l'interphone",
      'Vous êtes où ?',
    ]);
  });

  it('asks a confirmation for the message that closes the job, and for no other', () => {
    const [arriving, atDoor, late, done] = quickReplies('PROVIDER');

    expect([arriving, atDoor, late].map(needsConfirmation)).toEqual([false, false, false]);
    expect(needsConfirmation(done)).toBe(true);
    expect(quickReplies('CLIENT').some(needsConfirmation)).toBe(false);
  });

  it('are in the dictionaries, in French, English and Arabic', () => {
    for (const dictionary of [fr, en, ar]) {
      expect(Object.keys(dictionary.quickReplies).sort()).toEqual(
        [
          'arriving',
          'atDoor',
          'confirmMessage',
          'confirmSend',
          'confirmTitle',
          'done',
          'here',
          'hint',
          'late',
          'ring',
          'where',
        ].sort(),
      );
    }
  });

  it.each(['ADMIN', ''])('gives none to the role "%s"', (role) => {
    expect(quickReplies(role)).toEqual([]);
  });

  it('are all sent as they are, like a typed message', () => {
    for (const reply of [...quickReplies('PROVIDER'), ...quickReplies('CLIENT')]) {
      expect(messageToSend(reply)).toBe(reply);
    }
  });
});
