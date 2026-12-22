import {
  afterReviewed,
  appendFlags,
  flagsPath,
  flagsView,
  hasMoreFlags,
  isArabicText,
  isAlreadyReviewed,
  maskText,
  reasonLook,
  reviewErrorMessage,
  reviewPath,
  userLabel,
  type AdminChatFlag,
} from '@/lib/chat-flags';

function flag(id: string, overrides: Partial<AdminChatFlag> = {}): AdminChatFlag {
  return {
    id,
    reason: 'WRONG_TRADE',
    comment: null,
    status: 'OPEN',
    adminNote: null,
    reviewedAt: null,
    createdAt: new Date(2026, 11, 22, 10, 0, 0).toISOString(),
    user: { id: 'u1', name: 'Karim' },
    message: { id: 'm1', conversationId: 'c1', answer: 'Un plombier arrive.', question: 'fuite' },
    ...overrides,
  };
}

describe('flagsView (the four states)', () => {
  it('loading, error, empty and data', () => {
    expect(flagsView('loading', [])).toBe('loading');
    expect(flagsView('error', [])).toBe('error');
    expect(flagsView('ready', [])).toBe('empty');
    expect(flagsView('ready', [flag('a')])).toBe('data');
  });
});

describe('paths', () => {
  it('asks OPEN or REVIEWED, paged', () => {
    expect(flagsPath('open', 2)).toBe('/api/admin/chat-flags?status=OPEN&page=2&limit=20');
    expect(flagsPath('reviewed', 1)).toContain('status=REVIEWED');
  });
  it('builds the path of one flag', () => {
    expect(reviewPath('abc')).toBe('/api/admin/chat-flags/abc');
  });
});

describe('maskText', () => {
  it('hides e-mails and phone numbers', () => {
    expect(maskText('écrivez à a.b@mail.com ou appelez +216 22 123 456')).toBe(
      'écrivez à ••• ou appelez •••',
    );
  });
  it('keeps short numbers', () => {
    expect(maskText('il y a 3 fuites, 12 rue')).toBe('il y a 3 fuites, 12 rue');
  });
  it('cuts a long text', () => {
    expect(maskText('a'.repeat(300), 10)).toBe(`${'a'.repeat(10)}…`);
  });
});

describe('isArabicText', () => {
  it('detects Arabic letters', () => {
    expect(isArabicText('مرحبا')).toBe(true);
    expect(isArabicText('bonjour')).toBe(false);
    expect(isArabicText('')).toBe(false);
  });
});

describe('labels', () => {
  it('gives each reason an icon and a word', () => {
    for (const reason of ['WRONG_TRADE', 'WRONG_LANGUAGE', 'RUDE', 'OTHER']) {
      expect(reasonLook(reason).label).not.toBe('');
    }
    expect(reasonLook('RUDE').variant).toBe('critical');
    expect(reasonLook('NEW_REASON').icon).toBe('flag');
  });
  it('names the user as text and has a fallback', () => {
    expect(userLabel({ name: 'Karim' })).toContain('Karim');
    expect(userLabel({ name: '  ' })).not.toBe('');
  });
  it('has a message for each failure', () => {
    expect(reviewErrorMessage('NETWORK_ERROR')).not.toBe(reviewErrorMessage('NOT_FOUND'));
    expect(reviewErrorMessage('X')).not.toBe('');
    expect(isAlreadyReviewed('INVALID_TRANSITION')).toBe(true);
    expect(isAlreadyReviewed('NOT_FOUND')).toBe(false);
  });
});

describe('paging and review', () => {
  it('appends without a duplicate and knows when there is more', () => {
    expect(appendFlags([flag('a')], [flag('a'), flag('b')]).map((f) => f.id)).toEqual(['a', 'b']);
    expect(hasMoreFlags(1, 2)).toBe(true);
    expect(hasMoreFlags(2, 2)).toBe(false);
  });
  const list = { items: [flag('a'), flag('b')], total: 2, counts: { OPEN: 2, REVIEWED: 5 } };
  it('removes a reviewed flag from the "À voir" list and moves the counts', () => {
    const next = afterReviewed(list, 'a', 'open');
    expect(next.items.map((f) => f.id)).toEqual(['b']);
    expect(next.total).toBe(1);
    expect(next.counts).toEqual({ OPEN: 1, REVIEWED: 6 });
  });
  it('only changes the status in the "Vus" list', () => {
    const next = afterReviewed(list, 'a', 'reviewed');
    expect(next.items[0].status).toBe('REVIEWED');
    expect(next.total).toBe(2);
  });
  it('ignores a flag that is not in the list or already reviewed', () => {
    expect(afterReviewed(list, 'zzz', 'open')).toBe(list);
    const done = { ...list, items: [flag('a', { status: 'REVIEWED' })] };
    expect(afterReviewed(done, 'a', 'open')).toBe(done);
  });
});
