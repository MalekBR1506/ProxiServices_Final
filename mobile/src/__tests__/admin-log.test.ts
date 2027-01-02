import {
  appendItems,
  describeAction,
  hasMore,
  historyErrorMessage,
  logPath,
  relativeDate,
  targetLabel,
  type AdminLogItem,
} from '@/lib/admin-log';

// "Now" for the dates: Sunday 6 December 2026, 14:00 on the phone.
const NOW = new Date(2026, 11, 6, 14, 0, 0);
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;

describe('relativeDate', () => {
  it.each([
    [0, "à l'instant"],
    [30_000, "à l'instant"],
    [59_999, "à l'instant"],
    [MIN, 'il y a 1 min'],
    [5 * MIN, 'il y a 5 min'],
    [59 * MIN, 'il y a 59 min'],
    [HOUR, 'il y a 1 h'],
    [3 * HOUR + 20 * MIN, 'il y a 3 h'],
    [14 * HOUR, 'il y a 14 h'], // 00:00 today
  ])('%i ms ago is "%s"', (elapsed, expected) => {
    expect(relativeDate(ago(elapsed), NOW)).toBe(expected);
  });

  it('is "à l\'instant" for a date a little in the future (the clock of the phone is late)', () => {
    expect(relativeDate(ago(-2 * MIN), NOW)).toBe("à l'instant");
  });

  it('is "hier" for any time of the day before, even less than 24 h ago', () => {
    expect(relativeDate(new Date(2026, 11, 5, 23, 50).toISOString(), NOW)).toBe('hier');
    expect(relativeDate(new Date(2026, 11, 5, 0, 5).toISOString(), NOW)).toBe('hier');
    // 00:10 on the 6th: the action of 23:50 on the 5th is only 20 min old, but it is "hier".
    const early = new Date(2026, 11, 6, 0, 10);
    expect(relativeDate(new Date(2026, 11, 5, 23, 50).toISOString(), early)).toBe('il y a 20 min');
  });

  it('is the date from two days ago on, without the year in the same year', () => {
    expect(relativeDate(new Date(2026, 11, 4, 9, 0).toISOString(), NOW)).toBe('4 déc.');
    expect(relativeDate(new Date(2026, 0, 2, 9, 0).toISOString(), NOW)).toBe('2 janv.');
    expect(relativeDate(new Date(2026, 7, 15, 9, 0).toISOString(), NOW)).toBe('15 août');
  });

  it('adds the year for another year', () => {
    expect(relativeDate(new Date(2025, 11, 31, 9, 0).toISOString(), NOW)).toBe('31 déc. 2025');
  });

  it('is empty for a date that can not be read', () => {
    expect(relativeDate('not a date', NOW)).toBe('');
  });
});

describe('describeAction', () => {
  it('approved is a good badge with a check icon and the word Approuvé', () => {
    expect(describeAction('PROVIDER_APPROVED')).toEqual({
      label: 'Approuvé',
      variant: 'good',
      icon: 'check-circle',
    });
  });

  it('suspended is a critical badge with a cross icon and the word Suspendu', () => {
    expect(describeAction('PROVIDER_SUSPENDED')).toEqual({
      label: 'Suspendu',
      variant: 'critical',
      icon: 'x-circle',
    });
  });

  it('has a word and an icon for the other actions, neutral', () => {
    for (const action of ['REPORT_STATUS_CHANGED', 'CHAT_FLAG_REVIEWED']) {
      const look = describeAction(action);
      expect(look.variant).toBe('neutral');
      expect(look.label).not.toBe('');
      expect(look.icon).toBeTruthy();
    }
  });

  it('never leaves an action without a label, even a new one of the server', () => {
    expect(describeAction('SOMETHING_NEW')).toMatchObject({ label: 'Action', variant: 'neutral' });
  });
});

describe('targetLabel', () => {
  it('is the name of the provider', () => {
    expect(targetLabel({ targetType: 'PROVIDER', targetName: 'Throwaway M21' })).toBe(
      'Throwaway M21',
    );
  });

  it('says so when the provider does not exist any more', () => {
    expect(targetLabel({ targetType: 'PROVIDER', targetName: null })).toBe('Artisan supprimé');
  });

  it('has a name for a report and a chat message', () => {
    expect(targetLabel({ targetType: 'REPORT', targetName: null })).toBe('Signalement');
    expect(targetLabel({ targetType: 'CHAT_MESSAGE', targetName: null })).toBe(
      'Message du chatbot',
    );
  });
});

describe('logPath', () => {
  it('asks for a page of 20, with no targetType for "Tout"', () => {
    expect(logPath('all', 1)).toBe('/api/admin/log?page=1&limit=20');
    expect(logPath('all', 3)).toBe('/api/admin/log?page=3&limit=20');
  });

  it('maps each chip to its targetType', () => {
    expect(logPath('providers', 1)).toBe('/api/admin/log?page=1&limit=20&targetType=PROVIDER');
    expect(logPath('reports', 2)).toBe('/api/admin/log?page=2&limit=20&targetType=REPORT');
    expect(logPath('chatbot', 1)).toBe('/api/admin/log?page=1&limit=20&targetType=CHAT_MESSAGE');
  });
});

describe('paging', () => {
  const item = (id: string): AdminLogItem => ({
    id,
    action: 'PROVIDER_APPROVED',
    targetType: 'PROVIDER',
    targetId: 'p',
    note: null,
    createdAt: NOW.toISOString(),
    admin: { id: 'a', name: 'Admin' },
    targetName: 'X',
  });

  it('appends a page in order', () => {
    expect(appendItems([item('1'), item('2')], [item('3')]).map((i) => i.id)).toEqual([
      '1',
      '2',
      '3',
    ]);
  });

  it('drops a row that is already shown (an action was written while scrolling)', () => {
    expect(appendItems([item('1'), item('2')], [item('2'), item('3')]).map((i) => i.id)).toEqual([
      '1',
      '2',
      '3',
    ]);
  });

  it('has more while fewer rows are shown than the total', () => {
    expect(hasMore(20, 25)).toBe(true);
    expect(hasMore(25, 25)).toBe(false);
    expect(hasMore(0, 0)).toBe(false);
  });
});

describe('historyErrorMessage', () => {
  it('has its own sentence when the admin may not see the history', () => {
    expect(historyErrorMessage('FORBIDDEN')).toMatch(/pas accès à cet historique/);
  });

  it.each(['NETWORK_ERROR', 'NO_API_URL', 'INTERNAL_ERROR', ''])(
    'leaves %j to the shared error messages',
    (code) => {
      expect(historyErrorMessage(code)).toBeUndefined();
    },
  );
});
