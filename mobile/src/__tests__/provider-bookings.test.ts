import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  isOutdated,
  bookingCounters,
  canStartJob,
  changesBeforeAnswer,
  START_TOO_EARLY_HINT,
  counterStats,
  jobBody,
  jobErrorMessage,
  jobAccessibilityLabel,
  nextAction,
  answerBody,
  arrivalConfirmLabel,
  arrivalLabel,
  arrivalOptions,
  urgentTexts,
  answerErrorMessage,
  answerPath,
  applyStatus,
  declineAlertMessage,
  clientShortName,
  requestSections,
  requestSpoken,
  type ProviderBooking,
} from '@/lib/provider-bookings';

const booking = (overrides: Partial<ProviderBooking> = {}): ProviderBooking => ({
  id: 'b1',
  status: 'PENDING',
  scheduledAt: new Date(2026, 11, 2, 9, 30).toISOString(),
  address: '17 Avenue de la Liberté, Ben Arous',
  description: 'Fuite sous le lavabo',
  urgent: false,
  completedAt: null,
  client: { id: 'c1', name: 'Amine Gharbi', phone: '+21622123456' },
  service: { id: 's1', title: 'Réparation de fuite', priceMin: '70.000', priceMax: '70.000' },
  ...overrides,
});

describe('requestSections', () => {
  const at = (day: number) => new Date(2026, 11, day, 10, 0).toISOString();
  const all = [
    booking({ id: 'p2', status: 'PENDING', scheduledAt: at(5) }),
    booking({ id: 'p1', status: 'PENDING', scheduledAt: at(3) }),
    booking({ id: 'i', status: 'IN_PROGRESS', scheduledAt: at(8) }),
    booking({ id: 'a', status: 'ACCEPTED', scheduledAt: at(6) }),
    booking({ id: 'c', status: 'COMPLETED' }),
    booking({ id: 'd', status: 'DECLINED' }),
    booking({ id: 'x', status: 'CANCELLED' }),
  ];

  it('puts the pending bookings in the requests and the accepted or started ones in the jobs', () => {
    const { requests, active } = requestSections(all);
    expect(requests.map((item) => item.id)).toEqual(['p1', 'p2']);
    expect(active.map((item) => item.id)).toEqual(['a', 'i']);
  });

  it('leaves out the finished, declined and cancelled bookings', () => {
    const shown = requestSections(all);
    const ids = [...shown.requests, ...shown.active].map((item) => item.id);
    expect(ids).not.toEqual(expect.arrayContaining(['c']));
    expect(ids).not.toEqual(expect.arrayContaining(['d']));
    expect(ids).not.toEqual(expect.arrayContaining(['x']));
  });

  it('does not change the list it is given', () => {
    const copy = [...all];
    requestSections(all);
    expect(all).toEqual(copy);
  });

  it('gives two empty lists for no booking', () => {
    expect(requestSections([])).toEqual({ requests: [], active: [] });
  });
});

describe('urgent requests', () => {
  const at = (day: number) => new Date(2026, 11, day, 10, 0).toISOString();

  it('puts the urgent requests first, the one waiting longest on top, then the others by visit', () => {
    const { requests } = requestSections([
      booking({ id: 'late', scheduledAt: at(3) }),
      booking({ id: 'u2', urgent: true, scheduledAt: at(9) }),
      booking({ id: 'early', scheduledAt: at(1) }),
      booking({ id: 'u1', urgent: true, scheduledAt: at(8) }),
    ]);
    expect(requests.map((item) => item.id)).toEqual(['u1', 'u2', 'early', 'late']);
  });

  it('does not put an accepted urgent job above anything: only requests are sorted this way', () => {
    const { active } = requestSections([
      booking({ id: 'b', status: 'ACCEPTED', urgent: true, scheduledAt: at(9) }),
      booking({ id: 'a', status: 'ACCEPTED', scheduledAt: at(2) }),
    ]);
    expect(active.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('says "Dès que possible" for a pending one, and the arrival time once it is accepted', () => {
    const pending = booking({ urgent: true });
    expect(requestSpoken(pending)).toContain('Dès que possible');
    expect(declineAlertMessage(pending)).toContain('Dès que possible');
    expect(requestSpoken({ ...pending, status: 'ACCEPTED' })).not.toContain('Dès que possible');
  });

  it('sends the arrival time with the answer, and only when there is one', () => {
    expect(answerBody('ACCEPTED', '2026-12-21T12:15:00.000Z')).toEqual({
      status: 'ACCEPTED',
      arrivalAt: '2026-12-21T12:15:00.000Z',
    });
    expect(answerBody('DECLINED')).toEqual({ status: 'DECLINED' });
  });

  it('offers five arrival times from now, rounded up to 5 minutes, with the time in the label', () => {
    const options = arrivalOptions(new Date(2026, 11, 21, 11, 2, 30));
    expect(options.map((option) => option.minutes)).toEqual([30, 60, 90, 120, 180]);
    expect(options.map((option) => option.time)).toEqual([
      '11:35',
      '12:05',
      '12:35',
      '13:05',
      '14:05',
    ]);
    expect(options[0].label).toBe('Dans 30 min · 11:35');
    for (const option of options) {
      expect(option.at.getTime() % (5 * 60 * 1000)).toBe(0);
      expect(option.at.getTime()).toBeGreaterThanOrEqual(new Date(2026, 11, 21, 11, 2).getTime());
    }
  });

  it('writes the delays and the confirmation', () => {
    expect(arrivalLabel(30)).toBe('Dans 30 min');
    expect(arrivalLabel(60)).toBe('Dans 1 h');
    expect(arrivalLabel(90)).toBe('Dans 1 h 30');
    expect(arrivalConfirmLabel('15:30')).toBe('Confirmer, j’arrive vers 15:30');
  });
});

describe('clientShortName', () => {
  it('keeps the first name and the first letter of the last name', () => {
    expect(clientShortName('Malek Ben Rejeb')).toBe('Malek R.');
    expect(clientShortName('Sarra Trabelsi')).toBe('Sarra T.');
  });

  it('keeps a single name, and has a text for an empty one', () => {
    expect(clientShortName('Nour')).toBe('Nour');
    expect(clientShortName('  ')).toBe('Client');
    expect(clientShortName('utilisateur supprimé')).toBe('utilisateur S.');
  });
});

describe('requestSpoken', () => {
  it('reads the client, the service, when, where, the price and the status', () => {
    expect(requestSpoken(booking())).toBe(
      'Amine G., Réparation de fuite, mer. 2 déc. · 09:30, 17 Avenue de la Liberté, Ben Arous, 70 DT, En attente',
    );
  });

  it('leaves out what is missing', () => {
    expect(requestSpoken(booking({ service: null, scheduledAt: 'bad' }))).toBe(
      'Amine G., Service à préciser, 17 Avenue de la Liberté, Ben Arous, En attente',
    );
  });
});

describe('answering a request', () => {
  it('sends the status to the status route', () => {
    expect(answerPath('b 1')).toBe('/api/bookings/b%201/status');
    expect(answerBody('ACCEPTED')).toEqual({ status: 'ACCEPTED' });
    expect(answerBody('DECLINED')).toEqual({ status: 'DECLINED' });
  });

  it('changes the status of one booking without changing the list', () => {
    const list = [booking({ id: 'a' }), booking({ id: 'b' })];
    const next = applyStatus(list, 'b', 'DECLINED');
    expect(next.map((item) => item.status)).toEqual(['PENDING', 'DECLINED']);
    expect(list[1].status).toBe('PENDING');
    expect(applyStatus(next, 'b', 'PENDING')[1].status).toBe('PENDING');
  });

  it('writes the texts of the confirmation and of the errors', () => {
    expect(declineAlertMessage(booking())).toBe(
      'Amine G. · Réparation de fuite\nmer. 2 déc. · 09:30',
    );
    expect(answerErrorMessage('INVALID_TRANSITION')).toBe('Cette demande a déjà été traitée.');
    expect(answerErrorMessage('NOT_FOUND')).toBe('Demande introuvable.');
    expect(answerErrorMessage('NETWORK_ERROR')).not.toBe('');
  });
});

describe('start and complete', () => {
  it('gives the move a job can make', () => {
    expect(nextAction('ACCEPTED')).toBe('IN_PROGRESS');
    expect(nextAction('IN_PROGRESS')).toBe('COMPLETED');
    expect(nextAction('PENDING')).toBeNull();
    expect(nextAction('COMPLETED')).toBeNull();
    expect(nextAction('DECLINED')).toBeNull();
    expect(nextAction('CANCELLED')).toBeNull();
  });

  it('sends the status of the move', () => {
    expect(jobBody('IN_PROGRESS')).toEqual({ status: 'IN_PROGRESS' });
    expect(jobBody('COMPLETED')).toEqual({ status: 'COMPLETED' });
  });

  it('writes the labels and the error texts', () => {
    expect(jobAccessibilityLabel(booking(), 'IN_PROGRESS')).toBe('Démarrer le travail de Amine G.');
    expect(jobAccessibilityLabel(booking(), 'COMPLETED')).toBe('Terminer le travail de Amine G.');
    expect(jobErrorMessage('INVALID_TRANSITION')).toBe('Ce travail a déjà changé de statut.');
    expect(jobErrorMessage('NOT_FOUND')).toBe('Travail introuvable.');
    expect(jobErrorMessage('NETWORK_ERROR')).not.toBe('');
  });
});

describe('bookingCounters', () => {
  const now = new Date(2026, 11, 17, 12, 0);
  const done = (id: string, at: Date | null) =>
    booking({ id, status: 'COMPLETED', completedAt: at ? at.toISOString() : null });

  it('counts the pending, the active and the completed of this month', () => {
    const items = [
      booking({ id: 'p1', status: 'PENDING' }),
      booking({ id: 'p2', status: 'PENDING' }),
      booking({ id: 'a', status: 'ACCEPTED' }),
      booking({ id: 'i', status: 'IN_PROGRESS' }),
      booking({ id: 'd', status: 'DECLINED' }),
      booking({ id: 'x', status: 'CANCELLED' }),
      done('c1', new Date(2026, 11, 3, 16, 0)),
      done('c2', new Date(2026, 11, 7, 11, 0)),
    ];
    expect(bookingCounters(items, now)).toEqual({ pending: 2, active: 2, completedThisMonth: 2 });
  });

  it('leaves out the jobs of another month or year, and the ones without an end date', () => {
    const items = [
      done('last-month', new Date(2026, 10, 26, 11, 0)),
      done('same-month-last-year', new Date(2025, 11, 10, 11, 0)),
      done('no-date', null),
    ];
    expect(bookingCounters(items, now).completedThisMonth).toBe(0);
  });

  it('takes the first and the last moment of the month', () => {
    const items = [
      done('first', new Date(2026, 11, 1, 0, 0)),
      done('last', new Date(2026, 11, 31, 23, 59)),
      done('before', new Date(2026, 10, 30, 23, 59)),
      done('after', new Date(2027, 0, 1, 0, 0)),
    ];
    expect(bookingCounters(items, now).completedThisMonth).toBe(2);
  });

  it('gives zeros for no booking and writes the three stats', () => {
    const zero = bookingCounters([], now);
    expect(zero).toEqual({ pending: 0, active: 0, completedThisMonth: 0 });
    expect(counterStats({ pending: 1, active: 2, completedThisMonth: 3 })).toEqual([
      { value: '1', label: 'En attente' },
      { value: '2', label: 'En cours' },
      { value: '3', label: 'Ce mois-ci' },
    ]);
  });
});

describe('canStartJob', () => {
  // 22 December, 09:00 in Tunisia.
  const visit = { scheduledAt: '2026-12-22T08:00:00.000Z' };

  it('refuses to start before the day of the visit', () => {
    expect(canStartJob(visit, new Date('2026-12-18T10:00:00.000Z'))).toBe(false);
    expect(canStartJob(visit, new Date('2026-12-21T22:59:59.000Z'))).toBe(false);
  });

  it('allows it from 00:00 Tunisia time on that day, and after', () => {
    expect(canStartJob(visit, new Date('2026-12-21T23:00:00.000Z'))).toBe(true);
    expect(canStartJob(visit, new Date('2026-12-23T12:00:00.000Z'))).toBe(true);
  });

  it('refuses an unreadable date', () => {
    expect(canStartJob({ scheduledAt: 'soon' })).toBe(false);
  });

  it('has a text for the refusal of the server', () => {
    expect(jobErrorMessage('BOOKING_TOO_EARLY')).toBe(START_TOO_EARLY_HINT);
  });
});

describe('an answer that comes too late', () => {
  it('says the request expired and asks for a fresh list', () => {
    expect(answerErrorMessage('REQUEST_EXPIRED')).toBe('Cette demande a expiré.');
    expect(isOutdated('REQUEST_EXPIRED')).toBe(true);
    expect(isOutdated('NETWORK_ERROR')).toBe(false);
  });
});

describe('the texts of the urgent flow', () => {
  it('are in the dictionaries, in French, English and Arabic', () => {
    for (const dictionary of [fr, en, ar]) {
      expect(Object.keys(dictionary.urgent).sort()).toEqual(
        [
          'arrivalHint',
          'arrivalTitle',
          'badge',
          'confirm',
          'inHours',
          'inHoursMinutes',
          'inMinutes',
          'slotTaken',
        ].sort(),
      );
    }
  });

  it('says in French that the arrival time is not free', () => {
    expect(urgentTexts.slotTaken).toBe(
      'Vous avez déjà une réservation à cette heure. Choisissez une autre heure d’arrivée.',
    );
    expect(urgentTexts.badge).toBe('Urgent');
    expect(urgentTexts.arrivalTitle).toBe('Vous arrivez vers quelle heure ?');
  });
});

describe('changesBeforeAnswer', () => {
  it('changes the row at once for a decline and for a normal accept', () => {
    expect(changesBeforeAnswer('DECLINED')).toBe(true);
    expect(changesBeforeAnswer('ACCEPTED')).toBe(true);
  });

  it('keeps an urgent accept PENDING until the server answers, so the arrival sheet stays open', () => {
    expect(changesBeforeAnswer('ACCEPTED', '2027-01-02T10:00:00.000Z')).toBe(false);
  });
});

describe('the urgent texts in English', () => {
  it('writes the minutes after the hours', () => {
    expect(en.urgent.inHoursMinutes).toBe('In {{hours}} h {{minutes}} min');
  });
});
