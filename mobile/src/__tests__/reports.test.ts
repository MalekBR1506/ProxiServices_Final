import i18n from '@/i18n';
import ar from '@/i18n/ar.json';
import {
  ACTION_LABELS,
  actionLabel,
  appendReports,
  bookingRef,
  changeErrorMessage,
  chipLabel,
  describeStatus,
  hasMoreReports,
  isClosed,
  loadErrorMessage,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  nextActions,
  parties,
  canReport,
  openReportIds,
  reasonLabel,
  reasonsFor,
  reportAccessibilityLabel,
  reportHref,
  REASONS,
  REPORT_FILTERS,
  reportBody,
  reportsPath,
  RESOLUTION_GOAL_TEXT,
  resolutionGoalText,
  resolutionValue,
  rowDate,
  rowSpoken,
  rowSubtitle,
  reportLabel,
  openReportLabel,
  sendErrorMessage,
  validateReport,
  type AdminReport,
  type ReportCounts,
} from '@/lib/reports';

// "Now" for the dates: Thursday 17 December 2026, 14:00 on the phone.
const NOW = new Date(2026, 11, 17, 14, 0, 0);
const HOUR = 3_600_000;

function makeReport(overrides: Partial<AdminReport> = {}): AdminReport {
  return {
    id: 'ckx0000000000000000001042',
    reason: 'QUALITY',
    description: 'Le travail est resté inachevé.',
    status: 'OPEN',
    adminNote: null,
    resolvedAt: null,
    createdAt: new Date(NOW.getTime() - 2 * HOUR).toISOString(),
    updatedAt: new Date(NOW.getTime() - 2 * HOUR).toISOString(),
    reporter: { id: 'client-1', name: 'Ines R.' },
    booking: {
      id: 'ckx0000000000000000001042',
      status: 'ACCEPTED',
      scheduledAt: new Date(NOW.getTime() + HOUR).toISOString(),
      client: { id: 'client-1', name: 'Ines R.' },
      provider: { id: 'profile-1', name: 'Walid C.' },
    },
    ...overrides,
  };
}

describe('describeStatus', () => {
  it.each([
    ['OPEN', 'Ouvert', 'critical'],
    ['IN_REVIEW', 'En cours', 'warning'],
    ['RESOLVED', 'Résolu', 'good'],
    ['REJECTED', 'Rejeté', 'neutral'],
  ])('%s is the badge "%s" (%s)', (status, label, variant) => {
    expect(describeStatus(status)).toMatchObject({ label, variant });
  });

  it('gives every status an icon, so the colour is never the only signal', () => {
    for (const status of ['OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED', 'NEW_ONE']) {
      expect(describeStatus(status).icon).toBeTruthy();
    }
  });

  it('shows a neutral badge for a status that this version of the app does not know', () => {
    expect(describeStatus('ESCALATED')).toMatchObject({ label: 'Signalement', variant: 'neutral' });
  });
});

describe('isClosed and nextActions: the same table as the server', () => {
  it('closes RESOLVED and REJECTED only', () => {
    expect(['OPEN', 'IN_REVIEW'].map(isClosed)).toEqual([false, false]);
    expect(['RESOLVED', 'REJECTED'].map(isClosed)).toEqual([true, true]);
  });

  it('offers all three actions on an OPEN report', () => {
    expect(nextActions('OPEN')).toEqual(['IN_REVIEW', 'RESOLVED', 'REJECTED']);
  });

  it('does not offer "Prendre en charge" on a report that is already in review', () => {
    expect(nextActions('IN_REVIEW')).toEqual(['RESOLVED', 'REJECTED']);
  });

  it('offers nothing on a closed report, or on a status it does not know', () => {
    expect(nextActions('RESOLVED')).toEqual([]);
    expect(nextActions('REJECTED')).toEqual([]);
    expect(nextActions('ESCALATED')).toEqual([]);
  });

  it('has a label for every action', () => {
    expect(Object.keys(ACTION_LABELS).sort()).toEqual(['IN_REVIEW', 'REJECTED', 'RESOLVED']);
  });
});

describe('reasons', () => {
  it('has the four reasons of the server, each with a label', () => {
    expect(REASONS.map((entry) => entry.value)).toEqual([
      'NO_SHOW',
      'QUALITY',
      'PRICE',
      'BEHAVIOUR',
      'OTHER',
    ]);
    for (const entry of REASONS) expect(entry.label.length).toBeGreaterThan(3);
  });

  it('gives a generic title to a reason that is not known', () => {
    expect(reasonLabel('PRICE')).toBe('Prix différent du devis');
    expect(reasonLabel('SOMETHING_NEW')).toBe('Problème signalé');
  });
});

describe('filters and paths', () => {
  it('has a filter for each status, plus "Tous"', () => {
    expect(REPORT_FILTERS.map((entry) => entry.status)).toEqual([
      undefined,
      'OPEN',
      'IN_REVIEW',
      'RESOLVED',
      'REJECTED',
    ]);
  });

  it('builds the path of a page, with the status only when the filter has one', () => {
    expect(reportsPath('all', 1)).toBe('/api/admin/reports?page=1&limit=20');
    expect(reportsPath('open', 2)).toBe('/api/admin/reports?page=2&limit=20&status=OPEN');
    expect(reportsPath('review', 1)).toContain('status=IN_REVIEW');
    expect(reportsPath('resolved', 1)).toContain('status=RESOLVED');
    expect(reportsPath('rejected', 1)).toContain('status=REJECTED');
  });

  const counts: ReportCounts = { OPEN: 2, IN_REVIEW: 1, RESOLVED: 4, REJECTED: 0 };

  it('writes the count in the chip, like "Ouverts · 2", and a zero too', () => {
    expect(chipLabel('open', counts)).toBe('Ouverts · 2');
    expect(chipLabel('review', counts)).toBe('En cours · 1');
    expect(chipLabel('rejected', counts)).toBe('Rejetés · 0');
  });

  it('writes no number on "Tous", nor while the counts are not known', () => {
    expect(chipLabel('all', counts)).toBe('Tous');
    expect(chipLabel('open', null)).toBe('Ouverts');
  });
});

describe('rows', () => {
  it('shows the last four characters of the booking id in capitals', () => {
    expect(bookingRef('ckx0000000000000000001042')).toBe('Réservation #1042');
    expect(bookingRef('abcdef')).toBe('Réservation #CDEF');
    expect(bookingRef('ab')).toBe('Réservation #AB');
  });

  it('says who reports whom', () => {
    expect(parties(makeReport())).toBe('Ines R. contre Walid C.');
  });

  it('names the client as the other person when the provider wrote the report', () => {
    const report = makeReport({ reporter: { id: 'provider-user-1', name: 'Walid C.' } });

    expect(parties(report)).toBe('Walid C. contre Ines R.');
  });

  it('shows the booking and the parties on an open report', () => {
    expect(rowSubtitle(makeReport())).toBe('Réservation #1042 · Ines R. contre Walid C.');
  });

  it('shows the note of the admin on a closed report that has one', () => {
    const resolved = makeReport({
      status: 'RESOLVED',
      adminNote: 'remboursé 40 DT',
      booking: { ...makeReport().booking, id: 'ckx0000000000000000000998' },
    });

    expect(rowSubtitle(resolved)).toBe('Réservation #0998 · remboursé 40 DT');
  });

  it('keeps the parties on a closed report without a note, and ignores a note on an open one', () => {
    expect(rowSubtitle(makeReport({ status: 'RESOLVED' }))).toContain('Ines R. contre Walid C.');
    expect(rowSubtitle(makeReport({ status: 'IN_REVIEW', adminNote: 'Appel en cours' }))).toContain(
      'Ines R. contre Walid C.',
    );
  });

  it('gives the date of the row relative to now', () => {
    expect(rowDate(makeReport(), NOW)).toBe('il y a 2 h');
  });

  it('reads the whole row as one sentence for a screen reader', () => {
    expect(rowSpoken(makeReport(), NOW)).toBe(
      'Ouvert, Travail mal fait ou non terminé, Réservation #1042 · Ines R. contre Walid C., il y a 2 h',
    );
  });
});

describe('paging', () => {
  it('adds the next page without repeating a report that was already shown', () => {
    const shown = [makeReport({ id: 'a' }), makeReport({ id: 'b' })];
    const next = [makeReport({ id: 'b' }), makeReport({ id: 'c' })];

    expect(appendReports(shown, next).map((report) => report.id)).toEqual(['a', 'b', 'c']);
  });

  it('knows when there is more to load', () => {
    expect(hasMoreReports(20, 45)).toBe(true);
    expect(hasMoreReports(45, 45)).toBe(false);
    expect(hasMoreReports(0, 0)).toBe(false);
  });
});

describe('the average time to resolve', () => {
  it('writes days with a French comma', () => {
    expect(resolutionValue(1.6)).toBe('1,6 j');
    expect(resolutionValue(0)).toBe('0 j');
    expect(resolutionValue(12)).toBe('12 j');
  });

  it('writes a dash when no report was closed yet, or when the value is not a number', () => {
    expect(resolutionValue(null)).toBe('—');
    expect(resolutionValue(Number.NaN)).toBe('—');
  });

  it('has the goal of the design', () => {
    expect(RESOLUTION_GOAL_TEXT).toBe('objectif : moins de 2 jours');
  });
});

describe('the form of the client', () => {
  const description = 'Le plombier est parti sans finir le travail.';

  it('accepts a reason and a message', () => {
    expect(validateReport({ reason: 'NO_SHOW', description })).toEqual({});
  });

  it('asks for a reason and for a message', () => {
    expect(validateReport({ reason: null, description: '' })).toEqual({
      reason: 'Choisissez un motif.',
      description: 'Décrivez le problème.',
    });
  });

  it('counts the message after trimming it, like the server', () => {
    expect(
      validateReport({ reason: 'OTHER', description: `   ${'a'.repeat(DESCRIPTION_MIN)}   ` }),
    ).toEqual({});
    expect(
      validateReport({ reason: 'OTHER', description: `   ${'a'.repeat(DESCRIPTION_MIN - 1)}   ` })
        .description,
    ).toMatch(/au moins 10/);
    expect(validateReport({ reason: 'OTHER', description: '          ' }).description).toBe(
      'Décrivez le problème.',
    );
  });

  it('accepts a message of exactly the maximum and refuses one more character', () => {
    expect(validateReport({ reason: 'OTHER', description: 'a'.repeat(DESCRIPTION_MAX) })).toEqual(
      {},
    );
    expect(
      validateReport({ reason: 'OTHER', description: 'a'.repeat(DESCRIPTION_MAX + 1) }).description,
    ).toMatch(/au plus 1000/);
  });

  it('accepts Arabic and derja text', () => {
    expect(
      validateReport({ reason: 'NO_SHOW', description: 'الحرفي ما جاش في الوقت المحدد' }),
    ).toEqual({});
  });

  it('sends the booking, the reason and the trimmed message, nothing else', () => {
    expect(
      reportBody('booking-1', { reason: 'NO_SHOW', description: `  ${description}  ` }),
    ).toEqual({
      bookingId: 'booking-1',
      reason: 'NO_SHOW',
      description,
    });
  });
});

describe('error messages', () => {
  it('explains a failed load, with its own text for the network and for a refused access', () => {
    expect(loadErrorMessage('NETWORK_ERROR')).toMatch(/joindre le serveur/);
    expect(loadErrorMessage('NO_API_URL')).toMatch(/joindre le serveur/);
    expect(loadErrorMessage('FORBIDDEN')).toMatch(/pas accès/);
    expect(loadErrorMessage('INTERNAL_ERROR')).toMatch(/pas pu être chargés/);
  });

  it('explains a failed change of status', () => {
    expect(changeErrorMessage('INVALID_TRANSITION')).toMatch(/déjà été traité/);
    expect(changeErrorMessage('NOT_FOUND')).toMatch(/n'existe plus/);
    expect(changeErrorMessage('NETWORK_ERROR')).toMatch(/joindre le serveur/);
    expect(changeErrorMessage('VALIDATION_ERROR')).toMatch(/note/);
    expect(changeErrorMessage('INTERNAL_ERROR')).toMatch(/Réessayez/);
  });

  it('explains a failed send, including a booking that was already reported', () => {
    expect(sendErrorMessage('REPORT_ALREADY_EXISTS')).toBe(
      'Vous avez déjà un signalement en cours pour cette réservation.',
    );
    expect(sendErrorMessage('BOOKING_NOT_REPORTABLE')).toMatch(/pas été acceptée/);
    expect(sendErrorMessage('NOT_FOUND')).toMatch(/introuvable/);
    expect(sendErrorMessage('FORBIDDEN')).toMatch(/ne pouvez pas/);
    expect(sendErrorMessage('NETWORK_ERROR')).toMatch(/connexion/);
    expect(sendErrorMessage('UNKNOWN')).toMatch(/Réessayez/);
  });
});

describe('the button on a booking', () => {
  it.each(['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'])('is shown when the booking is %s', (status) => {
    expect(canReport({ status })).toBe(true);
  });

  it.each(['PENDING', 'DECLINED'])('is not shown when the booking is %s', (status) => {
    expect(canReport({ status })).toBe(false);
  });

  it('is shown on a cancelled booking only if it had been accepted', () => {
    expect(canReport({ status: 'CANCELLED' })).toBe(false);
    expect(canReport({ status: 'CANCELLED', acceptedAt: null })).toBe(false);
    expect(canReport({ status: 'CANCELLED', acceptedAt: '2026-12-18T09:00:00.000Z' })).toBe(true);
  });

  it('opens the report screen of the booking', () => {
    expect(reportHref('b1')).toEqual({
      pathname: '/report/[bookingId]',
      params: { bookingId: 'b1' },
    });
    expect(reportAccessibilityLabel('Sami')).toBe('Signaler un problème avec Sami');
  });
});

describe('the reasons of each role', () => {
  const labels = (role: string) => reasonsFor(role).map((entry) => entry.label);

  it('keeps the same five values for both', () => {
    const values = REASONS.map((entry) => entry.value);
    expect(reasonsFor('CLIENT').map((entry) => entry.value)).toEqual(values);
    expect(reasonsFor('PROVIDER').map((entry) => entry.value)).toEqual(values);
  });

  it('words them about the other person', () => {
    expect(labels('CLIENT')[0]).toBe("L'artisan n'est pas venu");
    expect(labels('PROVIDER')[0]).toBe("Le client n'était pas présent");
    expect(reasonLabel('NO_SHOW')).toBe('Absence au rendez-vous');
  });
});

describe('openReportIds', () => {
  it('keeps the bookings whose report is not closed', () => {
    const ids = openReportIds([
      { bookingId: 'a', status: 'OPEN' },
      { bookingId: 'b', status: 'IN_REVIEW' },
      { bookingId: 'c', status: 'RESOLVED' },
      { bookingId: 'd', status: 'REJECTED' },
    ]);
    expect([...ids]).toEqual(['a', 'b']);
  });
});

describe('the texts follow the language', () => {
  afterEach(async () => {
    await i18n.changeLanguage('fr');
  });

  it('French is the word-for-word text of the screens before the translation', () => {
    expect(reportLabel()).toBe('Signaler un problème');
    expect(openReportLabel()).toBe('Signalement en cours');
    expect(resolutionGoalText()).toBe(RESOLUTION_GOAL_TEXT);
    expect(actionLabel('RESOLVED')).toBe('Marquer comme résolu');
    expect(REPORT_FILTERS.map((entry) => entry.label)).toEqual([
      'Tous',
      'Ouverts',
      'En cours',
      'Résolus',
      'Rejetés',
    ]);
    expect(validateReport({ reason: null, description: 'court' })).toEqual({
      reason: 'Choisissez un motif.',
      description: 'Écrivez au moins 10 caractères.',
    });
    expect(sendErrorMessage('NETWORK_ERROR')).toBe(
      'Impossible de joindre le serveur. Vérifiez votre connexion.',
    );
    expect(changeErrorMessage('NETWORK_ERROR')).toBe(
      'Impossible de joindre le serveur. Vérifiez la connexion.',
    );
  });

  it('English: the same helpers and constants give the English texts', async () => {
    await i18n.changeLanguage('en');

    expect(reportLabel()).toBe('Report a problem');
    expect(reportAccessibilityLabel('Sami')).toBe('Report a problem with Sami');
    expect(REASONS[0].label).toBe('Missed appointment');
    expect(reasonsFor('CLIENT')[0].label).toBe('The provider did not come');
    expect(ACTION_LABELS.IN_REVIEW).toBe('Take it on');
    expect(chipLabel('open', { OPEN: 2, IN_REVIEW: 0, RESOLVED: 0, REJECTED: 0 })).toBe('Open · 2');
    expect(describeStatus('RESOLVED').label).toBe('Resolved');
    expect(describeStatus('ESCALATED').label).toBe('Report');
    expect(bookingRef('abcd4f2a')).toBe('Booking #4F2A');
    expect(resolutionValue(1.6)).toBe('1.6 d');
    expect(resolutionGoalText()).toBe('goal: under 2 days');
    expect(validateReport({ reason: 'OTHER', description: 'x'.repeat(1001) }).description).toBe(
      'Write at most 1000 characters.',
    );
    expect(loadErrorMessage('FORBIDDEN')).toBe('You do not have access to the reports.');
  });

  it('Arabic: the texts of ar.json, with the Arabic plural', async () => {
    await i18n.changeLanguage('ar');

    expect(reportLabel()).toBe(ar.reports.report);
    expect(describeStatus('OPEN').label).toBe(ar.reports.status.OPEN);
    expect(resolutionGoalText()).toBe(ar.reports.resolution.goal_two);
    expect(sendErrorMessage('NOT_FOUND')).toBe(ar.reports.sendErrors.notFound);
  });

  it('uses the t of a component when it is given', () => {
    const t = i18n.getFixedT('en');
    expect(reportLabel(t)).toBe('Report a problem');
    expect(reasonLabel('UNKNOWN', t)).toBe('Reported problem');
    expect(rowSubtitle(makeReport(), t)).toMatch(/^Booking #/);
  });
});
