import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  isOutdated,
  bookingCounters,
  canStartJob,
  START_TOO_EARLY_HINT,
  counterStats,
  jobBody,
  jobBodyFor,
  JOB_ALERT_TITLES,
  JOB_LABELS,
  JOB_SUCCESS,
  jobErrorMessage,
  jobAccessibilityLabel,
  nextAction,
  answerBody,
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
    expect(nextAction('ACCEPTED')).toBe('ON_THE_WAY');
    expect(nextAction('ON_THE_WAY')).toBe('IN_PROGRESS');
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

  it('sends the position of the provider only when they leave', () => {
    const position = { latitude: 36.8, longitude: 10.18 };
    expect(jobBody('ON_THE_WAY', position)).toEqual({
      status: 'ON_THE_WAY',
      latitude: 36.8,
      longitude: 10.18,
    });
    expect(jobBody('ON_THE_WAY', null)).toEqual({ status: 'ON_THE_WAY' });
    expect(jobBody('IN_PROGRESS', position)).toEqual({ status: 'IN_PROGRESS' });
  });

  it('reads the position once for leaving, and never for the other moves', async () => {
    const read = jest.fn().mockResolvedValue({ latitude: 36.8, longitude: 10.18 });

    expect(await jobBodyFor('ON_THE_WAY', read)).toEqual({
      status: 'ON_THE_WAY',
      latitude: 36.8,
      longitude: 10.18,
    });
    expect(await jobBodyFor('IN_PROGRESS', read)).toEqual({ status: 'IN_PROGRESS' });
    expect(await jobBodyFor('COMPLETED', read)).toEqual({ status: 'COMPLETED' });
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('still leaves when the position cannot be read', async () => {
    expect(await jobBodyFor('ON_THE_WAY', () => Promise.resolve(null))).toEqual({
      status: 'ON_THE_WAY',
    });
  });

  it('has the texts of leaving in French', () => {
    expect(JOB_LABELS.ON_THE_WAY).toBe('Je suis en route');
    expect(JOB_ALERT_TITLES.ON_THE_WAY).toBe('Partir pour ce rendez-vous ?');
    expect(JOB_SUCCESS.ON_THE_WAY).toBe('Le client est prévenu.');
  });

  it('keeps an accepted job, a job on the way and a started job in the active section', () => {
    const ids = requestSections([
      booking({ id: 'a', status: 'ACCEPTED' }),
      booking({ id: 'b', status: 'ON_THE_WAY' }),
      booking({ id: 'c', status: 'IN_PROGRESS' }),
      booking({ id: 'd', status: 'COMPLETED' }),
    ]).active.map((item) => item.id);
    expect(ids.sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('the dictionaries of leaving', () => {
  it('have the same texts in French, English and Arabic', () => {
    for (const dictionary of [fr, en, ar]) {
      expect(Object.keys(dictionary.onTheWay).sort()).toEqual(
        [
          'alertTitle',
          'button',
          'eta',
          'etaSpoken',
          'notification',
          'status',
          'step',
          'success',
        ].sort(),
      );
    }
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
