import { isAgendaBooking, type Agenda, type AgendaBooking } from '@/components/provider/agenda';
import {
  DAY_MAP_STATUSES,
  dayMapTexts,
  dayText,
  directionsUrl,
  jobsWithPosition,
  positionMessage,
  regionForJobs,
  todayJobs,
  type DayJob,
} from '@/components/provider/day-map';
import { GREATER_TUNIS_REGION } from '@/components/search/map';

// "Ma journée" (R24): which bookings are today's jobs, in which order, and what the list and the map
// show. Tunisia is at UTC+1 all year: 23:00 UTC is already the next day in Tunis.

// 10:00 in Tunis on 2 January 2027.
const NOW = new Date('2027-01-02T09:00:00Z');

const booking = (id: string, scheduledAt: string, extra: Partial<AgendaBooking> = {}) =>
  ({
    id,
    scheduledAt,
    status: 'ACCEPTED',
    clientName: `Client ${id}`,
    clientPhone: '+21620111222',
    serviceTitle: 'Fuite',
    address: `Adresse ${id}`,
    latitude: 36.8,
    longitude: 10.18,
    ...extra,
  }) as AgendaBooking;

// The answer of the agenda route: the bookings grouped by their day in Tunis.
function agendaOf(bookings: AgendaBooking[]): Agenda {
  const days = new Map<string, AgendaBooking[]>();
  for (const item of bookings) {
    const date = new Date(new Date(item.scheduledAt).getTime() + 3_600_000)
      .toISOString()
      .slice(0, 10);
    days.set(date, [...(days.get(date) ?? []), item]);
  }
  return {
    month: '2027-01',
    timeZone: 'Africa/Tunis',
    days: [...days.entries()].map(([date, list]) => ({ date, count: list.length, bookings: list })),
  };
}

const ids = (jobs: readonly DayJob[]) => jobs.map((job) => job.id);

describe('todayJobs: the order of the day', () => {
  it('puts the jobs in time order and numbers them from 1', () => {
    const jobs = todayJobs(
      agendaOf([
        booking('late', '2027-01-02T15:00:00Z'),
        booking('early', '2027-01-02T07:30:00Z'),
        booking('noon', '2027-01-02T11:00:00Z'),
      ]),
      NOW,
    );
    expect(ids(jobs)).toEqual(['early', 'noon', 'late']);
    expect(jobs.map((job) => job.number)).toEqual([1, 2, 3]);
    expect(jobs.map((job) => job.time)).toEqual(['08:30', '12:00', '16:00']);
  });

  it('keeps the same order for two jobs at the same time (by id)', () => {
    const jobs = todayJobs(
      agendaOf([booking('b', '2027-01-02T10:00:00Z'), booking('a', '2027-01-02T10:00:00Z')]),
      NOW,
    );
    expect(ids(jobs)).toEqual(['a', 'b']);
  });

  it('keeps the client, the address and the position of each job', () => {
    const [job] = todayJobs(agendaOf([booking('x', '2027-01-02T10:00:00Z')]), NOW);
    expect(job).toEqual({
      id: 'x',
      number: 1,
      scheduledAt: '2027-01-02T10:00:00Z',
      time: '11:00',
      status: 'ACCEPTED',
      clientName: 'Client x',
      address: 'Adresse x',
      position: { latitude: 36.8, longitude: 10.18 },
    });
  });
});

describe('todayJobs: the statuses', () => {
  it('keeps only ACCEPTED and IN_PROGRESS', () => {
    expect(DAY_MAP_STATUSES).toEqual(['ACCEPTED', 'IN_PROGRESS']);
    const statuses = ['PENDING', 'ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
    const jobs = todayJobs(
      agendaOf(
        statuses.map((status, index) =>
          booking(status, `2027-01-02T${String(index + 7).padStart(2, '0')}:00:00Z`, {
            status: status as AgendaBooking['status'],
          }),
        ),
      ),
      NOW,
    );
    expect(ids(jobs)).toEqual(['ACCEPTED', 'IN_PROGRESS']);
    expect(jobs.map((job) => job.number)).toEqual([1, 2]);
  });
});

describe('todayJobs: the day in Tunis', () => {
  it('starts at midnight in Tunis (23:00 UTC the day before)', () => {
    const jobs = todayJobs(
      agendaOf([
        booking('yesterday', '2027-01-01T22:59:59Z'), // 23:59:59 on the 1st in Tunis
        booking('first', '2027-01-01T23:00:00Z'), // 00:00 on the 2nd in Tunis
      ]),
      NOW,
    );
    expect(ids(jobs)).toEqual(['first']);
  });

  it('ends before midnight in Tunis (23:00 UTC the same day)', () => {
    const jobs = todayJobs(
      agendaOf([
        booking('last', '2027-01-02T22:59:59Z'), // 23:59:59 on the 2nd in Tunis
        booking('tomorrow', '2027-01-02T23:00:00Z'), // 00:00 on the 3rd in Tunis
      ]),
      NOW,
    );
    expect(ids(jobs)).toEqual(['last']);
  });

  it('uses the day in Tunis, not the day in UTC, when it is just after midnight in Tunis', () => {
    // 00:30 on the 3rd in Tunis, still the 2nd in UTC.
    const night = new Date('2027-01-02T23:30:00Z');
    const jobs = todayJobs(
      agendaOf([
        booking('second', '2027-01-02T10:00:00Z'),
        booking('third', '2027-01-03T08:00:00Z'),
      ]),
      night,
    );
    expect(ids(jobs)).toEqual(['third']);
  });

  it('does not trust a wrong day in the answer: each time is read again', () => {
    const agenda: Agenda = {
      month: '2027-01',
      timeZone: 'Africa/Tunis',
      days: [
        {
          date: '2027-01-02',
          count: 2,
          bookings: [
            booking('today', '2027-01-02T10:00:00Z'),
            booking('x', '2027-01-03T10:00:00Z'),
          ],
        },
      ],
    };
    expect(ids(todayJobs(agenda, NOW))).toEqual(['today']);
  });
});

describe('todayJobs: a job without a position', () => {
  it('stays in the list, without a pin', () => {
    const jobs = todayJobs(
      agendaOf([
        booking('placed', '2027-01-02T08:00:00Z'),
        booking('old', '2027-01-02T09:00:00Z', { latitude: null, longitude: null }),
        booking('missing', '2027-01-02T10:00:00Z', { latitude: undefined, longitude: undefined }),
        booking('broken', '2027-01-02T11:00:00Z', { latitude: 200, longitude: 10 }),
      ]),
      NOW,
    );
    expect(ids(jobs)).toEqual(['placed', 'old', 'missing', 'broken']);
    expect(jobs.map((job) => job.position === null)).toEqual([false, true, true, true]);
    expect(ids(jobsWithPosition(jobs))).toEqual(['placed']);
  });

  it('says "Pas de position sur la carte" in the label of its row, in the three languages', () => {
    const [job] = todayJobs(
      agendaOf([booking('old', '2027-01-02T09:00:00Z', { latitude: null, longitude: null })]),
      NOW,
    );
    for (const locale of ['fr', 'en', 'ar'] as const) {
      const texts = dayMapTexts(locale);
      expect(texts.rowLabel(job)).toContain(texts.noPosition);
    }
    const [placed] = todayJobs(agendaOf([booking('p', '2027-01-02T09:00:00Z')]), NOW);
    expect(dayMapTexts('fr').rowLabel(placed)).not.toContain('Pas de position');
  });

  it('shows "Adresse non disponible" when the address is missing or blank', () => {
    const jobs = todayJobs(
      agendaOf([
        booking('none', '2027-01-02T08:00:00Z', { address: null }),
        booking('blank', '2027-01-02T09:00:00Z', { address: '   ' }),
      ]),
      NOW,
    );
    expect(jobs.map((job) => job.address)).toEqual([null, null]);
    expect(dayMapTexts('fr').rowLabel(jobs[0])).toContain('Adresse non disponible');
  });
});

describe('todayJobs: an empty day', () => {
  it('has no job when there is no booking today, or only requests and finished jobs', () => {
    expect(todayJobs(agendaOf([]), NOW)).toEqual([]);
    expect(todayJobs(null, NOW)).toEqual([]);
    expect(todayJobs(agendaOf([booking('tomorrow', '2027-01-03T10:00:00Z')]), NOW)).toEqual([]);
    expect(
      todayJobs(
        agendaOf([
          booking('p', '2027-01-02T08:00:00Z', { status: 'PENDING' }),
          booking('c', '2027-01-02T09:00:00Z', { status: 'COMPLETED' }),
        ]),
        NOW,
      ),
    ).toEqual([]);
  });
});

describe('directionsUrl: "Itinéraire"', () => {
  const place = { position: { latitude: 36.8, longitude: 10.18 }, address: '12 rue de Marseille' };

  it('opens Plans on iOS and the maps app on Android, at the position', () => {
    expect(directionsUrl(place, 'ios')).toBe('maps://?daddr=36.8,10.18');
    expect(directionsUrl(place, 'android')).toBe('geo:36.8,10.18?q=36.8,10.18');
  });

  it('uses the address when there is no position, and nothing when there is neither', () => {
    const noPosition = { position: null, address: '12 rue de Marseille, Tunis' };
    expect(directionsUrl(noPosition, 'ios')).toBe(
      'maps://?daddr=12%20rue%20de%20Marseille%2C%20Tunis',
    );
    expect(directionsUrl(noPosition, 'android')).toBe(
      'geo:0,0?q=12%20rue%20de%20Marseille%2C%20Tunis',
    );
    expect(directionsUrl({ position: null, address: null }, 'ios')).toBeNull();
  });
});

describe('regionForJobs', () => {
  const at = (id: string, latitude: number | null, longitude: number | null) =>
    todayJobs(agendaOf([booking(id, '2027-01-02T10:00:00Z', { latitude, longitude })]), NOW)[0];

  it('starts on Greater Tunis when no job has a position', () => {
    expect(regionForJobs([])).toEqual(GREATER_TUNIS_REGION);
    expect(regionForJobs([at('old', null, null)])).toEqual(GREATER_TUNIS_REGION);
  });

  it('shows every pin, and the provider when his position is known', () => {
    const region = regionForJobs([at('a', 36.8, 10.1), at('b', 36.9, 10.3)]);
    expect(region.latitude).toBeCloseTo(36.85);
    expect(region.longitude).toBeCloseTo(10.2);
    expect(region.longitudeDelta).toBeGreaterThanOrEqual(0.2);
    const withMe = regionForJobs([at('a', 36.8, 10.1)], { latitude: 36.4, longitude: 10.1 });
    expect(withMe.latitude).toBeCloseTo(36.6);
    expect(withMe.latitudeDelta).toBeGreaterThanOrEqual(0.4);
  });
});

describe('texts', () => {
  const locales = ['fr', 'en', 'ar'] as const;
  const [job] = todayJobs(agendaOf([booking('x', '2027-01-02T10:00:00Z')]), NOW);

  it('has the same texts in French, Arabic and English', () => {
    const keys = Object.keys(dayMapTexts('fr')).sort();
    for (const locale of locales) expect(Object.keys(dayMapTexts(locale)).sort()).toEqual(keys);
  });

  it('writes the Arabic texts with Arabic letters and keeps Latin digits for times and numbers', () => {
    const ar = dayMapTexts('ar');
    for (const value of Object.values(ar)) {
      if (typeof value === 'string') expect(value).toMatch(/[\u0600-\u06FF]/);
    }
    expect(ar.pinLabel(job)).toContain('1. 11:00');
    expect(ar.count(3)).toContain('3');
    expect(ar.today(dayText(NOW))).toContain('02/01/2027');
  });

  it('says the number, the time, the client, the status and the address of a row', () => {
    expect(dayMapTexts('fr').rowLabel(job)).toBe(
      'Intervention 1 à 11:00, Client x, Acceptée, Adresse x',
    );
    expect(dayMapTexts('en').rowLabel(job)).toBe('Job 1 at 11:00, Client x, Accepted, Adresse x');
    expect(dayMapTexts('fr').directionsLabel(job)).toBe(
      'Itinéraire vers l’intervention 1, Client x',
    );
  });

  it('counts the jobs of the day', () => {
    expect(dayMapTexts('fr').count(1)).toBe('1 intervention');
    expect(dayMapTexts('fr').count(2)).toBe('2 interventions');
    expect(dayMapTexts('en').count(1)).toBe('1 job');
    expect(dayMapTexts('en').count(0)).toBe('0 jobs');
  });

  it('writes the day as in Tunisia, in Tunis time', () => {
    expect(dayText(NOW)).toBe('02/01/2027');
    expect(dayText(new Date('2027-01-02T23:30:00Z'))).toBe('03/01/2027');
  });

  it('explains a refused position and says nothing while there is no problem', () => {
    const fr = dayMapTexts('fr');
    expect(positionMessage('denied', fr)).toBe(fr.positionDenied);
    expect(positionMessage('blocked', fr)).toBe(fr.positionBlocked);
    expect(positionMessage('failed', fr)).toBe(fr.positionFailed);
    for (const status of ['idle', 'loading', 'ready'] as const) {
      expect(positionMessage(status, fr)).toBeNull();
    }
  });
});

describe('isAgendaBooking with the place of the job', () => {
  const base = {
    id: 'b1',
    scheduledAt: '2027-01-02T10:00:00.000Z',
    status: 'ACCEPTED',
    clientName: 'Leila',
    clientPhone: null,
    serviceTitle: null,
  };

  it('accepts an answer with or without the address and the position (an older server)', () => {
    expect(isAgendaBooking(base)).toBe(true);
    expect(isAgendaBooking({ ...base, address: null, latitude: null, longitude: null })).toBe(true);
    expect(isAgendaBooking({ ...base, address: 'Tunis', latitude: 36.8, longitude: 10.18 })).toBe(
      true,
    );
  });

  it('refuses a position or an address of the wrong type', () => {
    expect(isAgendaBooking({ ...base, latitude: '36.8' })).toBe(false);
    expect(isAgendaBooking({ ...base, address: 12 })).toBe(false);
  });
});
