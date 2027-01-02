import { evidenceStrings } from '@/components/admin/evidence-strings';
import {
  actionError,
  countOrNotAvailable,
  dateOrNotAvailable,
  effectsLines,
  labelOf,
  loadError,
  orNotAvailable,
  otherSideText,
  pendingField,
  ratingLine,
  reportOf,
  sideLabel,
  warningsLine,
} from '@/components/admin/evidence-view';
import {
  canDecide,
  dateTimeText,
  decisionBody,
  evidencePath,
  otherSide,
  readEffects,
  readEvidence,
  userIdOf,
  warningBody,
  warningPath,
  type Evidence,
} from '@/lib/evidence';

// R33: the evidence panel of a report (read only) and the decision under it.

const fr = evidenceStrings.fr;
const en = evidenceStrings.en;
const ar = evidenceStrings.ar;

// The example of docs/api-contract.md, "Booking evidence".
const ANSWER = {
  evidence: {
    booking: {
      id: 'cm4bk0001',
      status: 'ACCEPTED',
      scheduledAt: '2027-01-05T09:00:00.000Z',
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau.',
      createdAt: '2027-01-01T10:00:00.000Z',
      service: { id: 'cm4sv0001', title: 'Dépannage plomberie' },
    },
    client: { userId: 'cm4us0001', name: 'Leila' },
    provider: { userId: 'cm4us0002', profileId: 'cm4pp0001', name: 'Sami' },
    timeline: [
      { status: 'PENDING', at: '2027-01-01T10:00:00.000Z', by: 'CLIENT' },
      { status: 'ACCEPTED', at: '2027-01-02T10:00:00.000Z', by: 'PROVIDER' },
      { status: 'CANCELLED', at: '2027-01-03T10:00:00.000Z', by: null },
    ],
    messages: [
      {
        id: 'cm4ms0001',
        sender: 'CLIENT',
        text: 'Vous êtes où ?',
        createdAt: '2027-01-05T09:10:00.000Z',
        readAt: null,
      },
    ],
    messagesTruncated: false,
    reports: [
      {
        id: 'cm4rp0001',
        reason: 'NO_SHOW',
        status: 'OPEN',
        filedBy: 'CLIENT',
        createdAt: '2027-01-05T10:00:00.000Z',
      },
    ],
    estimate: null,
    finalPrice: null,
    enRouteAt: null,
    arrivedAt: null,
    photos: null,
    history: {
      client: {
        userId: 'cm4us0001',
        name: 'Leila',
        reportsAgainst: 0,
        cancelledBookings: 1,
        completedBookings: 3,
        warnings: { total: 0, inLast3Months: 0, noShow: 0, latest: [] },
        rating: null,
      },
      provider: {
        userId: 'cm4us0002',
        name: 'Sami',
        reportsAgainst: 1,
        cancelledBookings: 1,
        completedBookings: 12,
        warnings: {
          total: 1,
          inLast3Months: 1,
          noShow: 1,
          latest: [
            {
              id: 'cm4wn0001',
              reason: 'NO_SHOW',
              severity: 'NORMAL',
              createdAt: '2027-01-06T09:00:00.000Z',
            },
          ],
        },
        rating: { average: 4.5, count: 8 },
      },
    },
  },
};

function evidence(): Evidence {
  const read = readEvidence(ANSWER);
  if (read === null) throw new Error('the example of the contract must be read');
  return read;
}

describe('readEvidence', () => {
  it('reads the example of the contract', () => {
    const read = evidence();
    expect(read.booking).toEqual({
      id: 'cm4bk0001',
      status: 'ACCEPTED',
      scheduledAt: '2027-01-05T09:00:00.000Z',
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau.',
      createdAt: '2027-01-01T10:00:00.000Z',
      serviceTitle: 'Dépannage plomberie',
    });
    expect(read.timeline.map((step) => step.by)).toEqual(['CLIENT', 'PROVIDER', null]);
    expect(read.messages[0]).toMatchObject({ sender: 'CLIENT', readAt: null });
    expect(read.reports[0]).toMatchObject({ id: 'cm4rp0001', filedBy: 'CLIENT' });
    expect(read.history.provider.rating).toEqual({ average: 4.5, count: 8 });
    expect(read.history.client.rating).toBeNull();
    expect(read.history.provider.warnings.latest).toHaveLength(1);
  });

  it('refuses an answer that is not an evidence', () => {
    expect(readEvidence(null)).toBeNull();
    expect(readEvidence({})).toBeNull();
    expect(readEvidence({ evidence: { booking: {} } })).toBeNull();
    expect(readEvidence({ evidence: [] })).toBeNull();
  });

  it('turns every missing or wrong value into null or an empty list, never a guess', () => {
    const read = readEvidence({
      evidence: {
        booking: { id: 'b1', status: 42, address: '  ', scheduledAt: null },
        timeline: 'nope',
        messages: [{ id: 'm1', sender: 'ADMIN', text: 7 }, { text: 'no id' }],
        reports: [{ id: 'r1' }],
        history: { client: { reportsAgainst: -1, completedBookings: 'x' } },
      },
    });
    expect(read).not.toBeNull();
    if (read === null) return;
    expect(read.booking).toMatchObject({ status: null, address: null, scheduledAt: null });
    expect(read.timeline).toEqual([]);
    expect(read.messages).toEqual([
      { id: 'm1', sender: null, text: '', createdAt: null, readAt: null },
    ]);
    expect(read.reports[0]).toMatchObject({ reason: 'OTHER', status: 'OPEN', filedBy: null });
    expect(read.history.client.reportsAgainst).toBeNull();
    expect(read.history.client.completedBookings).toBeNull();
    expect(read.history.provider.warnings).toEqual({
      total: null,
      inLast3Months: null,
      noShow: null,
      latest: [],
    });
    expect(read.estimate).toBeNull();
    expect(read.photos).toBeNull();
  });

  it('builds the path of the route', () => {
    expect(evidencePath('cm4bk0001')).toBe('/api/admin/bookings/cm4bk0001/evidence');
    expect(evidencePath('a/b')).toBe('/api/admin/bookings/a%2Fb/evidence');
  });
});

describe('the values of the panel', () => {
  it('writes the dates in Tunis time with Latin digits', () => {
    // 09:00 UTC is 10:00 in Tunis (UTC+1, no summer time).
    expect(dateTimeText('2027-01-05T09:00:00.000Z')).toBe('05/01/2027 10:00');
    expect(dateTimeText('2027-01-05T23:30:00.000Z')).toBe('06/01/2027 00:30');
    expect(dateTimeText(null)).toBeNull();
    expect(dateTimeText('not a date')).toBeNull();
  });

  it('shows "Non disponible" for every null value, in the three languages', () => {
    expect(orNotAvailable(null, fr)).toBe('Non disponible');
    expect(dateOrNotAvailable(null, en)).toBe('Not available');
    expect(countOrNotAvailable(null, ar)).toBe('غير متوفر');
    expect(countOrNotAvailable(0, fr)).toBe('0');
    expect(pendingField(null, fr)).toBe('Non disponible');
    expect(pendingField({ min: 40 }, fr)).toBe('Enregistré');
  });

  it('shows the fields of the pull requests that are not merged as not available', () => {
    const read = evidence();
    expect(pendingField(read.estimate, fr)).toBe(fr.notAvailable);
    expect(pendingField(read.finalPrice, fr)).toBe(fr.notAvailable);
    expect(dateOrNotAvailable(read.enRouteAt, fr)).toBe(fr.notAvailable);
    expect(dateOrNotAvailable(read.arrivedAt, fr)).toBe(fr.notAvailable);
    expect(pendingField(read.photos, fr)).toBe(fr.notAvailable);
  });

  it('names the statuses, reasons and sides, and keeps an unknown code as it is', () => {
    expect(labelOf(fr.bookingStatus, 'ACCEPTED')).toBe('Acceptée');
    expect(labelOf(en.reasons, 'NO_SHOW')).toBe('No-show');
    expect(labelOf(fr.bookingStatus, 'NEW_STATUS')).toBe('NEW_STATUS');
    expect(sideLabel('PROVIDER', fr)).toBe('Artisan');
    expect(sideLabel(null, fr)).toBe('Non précisé');
  });

  it('sums up the warnings and the rating of each person', () => {
    const { client, provider } = evidence().history;
    expect(warningsLine(provider, fr)).toBe('1 au total, 1 ces 3 derniers mois, 1 pour absence');
    expect(ratingLine(provider, 'fr', fr)).toBe('4,5 sur 5 (8 avis)');
    expect(ratingLine(provider, 'en', en)).toBe('4.5 out of 5 (8 reviews)');
    expect(ratingLine(client, 'fr', fr)).toBe('Non disponible');
    const unknown = readEvidence({ evidence: { booking: { id: 'b' } } });
    expect(unknown && warningsLine(unknown.history.client, fr)).toBe('Non disponible');
  });

  it('says why the evidence did not load', () => {
    expect(loadError('NOT_FOUND', fr)).toBe(fr.notFound);
    expect(loadError('FORBIDDEN', fr)).toBe(fr.forbidden);
    expect(loadError('NETWORK_ERROR', fr)).toBe(fr.error);
  });
});

describe('the decision', () => {
  it('finds the report of the booking, and nothing for another one', () => {
    const read = evidence();
    expect(reportOf(read, 'cm4rp0001')?.reason).toBe('NO_SHOW');
    expect(reportOf(read, 'other')).toBeNull();
    expect(reportOf(read, null)).toBeNull();
  });

  it('asks the side that did not file the report for its version, by hand', () => {
    const read = evidence();
    expect(otherSide('CLIENT')).toBe('PROVIDER');
    expect(otherSide('PROVIDER')).toBe('CLIENT');
    expect(otherSide(null)).toBeNull();
    expect(otherSideText(read, 'CLIENT', fr)).toContain('Artisan (Sami)');
    expect(otherSideText(read, 'PROVIDER', en)).toContain('Client (Leila)');
    expect(otherSideText(read, null, fr)).toBe(fr.decision.otherSideUnknown);
  });

  it('builds the warning for the chosen person, through the route of Malek', () => {
    const read = evidence();
    expect(userIdOf(read, 'PROVIDER')).toBe('cm4us0002');
    expect(warningPath('cm4us0002')).toBe('/api/admin/users/cm4us0002/warnings');
    expect(
      warningBody('cm4rp0001', {
        who: 'PROVIDER',
        reason: 'NO_SHOW',
        severity: 'NORMAL',
        note: '  ',
      }),
    ).toEqual({ reportId: 'cm4rp0001', reason: 'NO_SHOW', severity: 'NORMAL' });
    expect(
      warningBody('r', {
        who: 'CLIENT',
        reason: 'OTHER',
        severity: 'SERIOUS',
        note: 'x'.repeat(600),
      }).note,
    ).toHaveLength(500);
  });

  it('closes only with a written decision', () => {
    expect(canDecide('', false)).toBe(false);
    expect(canDecide('   ', false)).toBe(false);
    expect(canDecide('Artisan absent', true)).toBe(false);
    expect(canDecide('Artisan absent', false)).toBe(true);
    expect(decisionBody('RESOLVED', '  Artisan absent ')).toEqual({
      status: 'RESOLVED',
      adminNote: 'Artisan absent',
    });
    expect(decisionBody('REJECTED', 'y'.repeat(700)).adminNote).toHaveLength(500);
  });

  it('reads the steps the server applied after a warning', () => {
    const effects = readEffects({
      warning: {},
      effects: {
        warningsInLast3Months: 3,
        suspendedUntil: '2027-01-12T09:00:00.000Z',
        suspendedIndefinitely: false,
        rankingPenaltyUntil: '2027-04-05T09:00:00.000Z',
        confirmEachBooking: true,
      },
    });
    expect(effects).not.toBeNull();
    if (effects === null) return;
    expect(effectsLines(effects, fr)).toEqual([
      'Avertissements ces 3 derniers mois : 3',
      "Compte suspendu jusqu'au 12/01/2027 10:00",
      "Classement pénalisé jusqu'au 05/04/2027 10:00",
      'Doit maintenant confirmer chaque réservation',
    ]);
    expect(
      effectsLines({ ...effects, suspendedIndefinitely: true, rankingPenaltyUntil: null }, en)[1],
    ).toBe('Account suspended until an admin decides');
    expect(readEffects({})).toBeNull();
  });

  it('explains each error of the routes', () => {
    expect(actionError('USER_NOT_IN_REPORT', fr)).toBe(fr.decision.errors.notInReport);
    expect(actionError('INVALID_TRANSITION', fr)).toBe(fr.decision.errors.transition);
    expect(actionError('NETWORK_ERROR', en)).toBe(en.decision.errors.network);
    expect(actionError('SOMETHING', ar)).toBe(ar.decision.errors.other);
  });
});

describe('the texts', () => {
  // Every text of one language, flattened, with its path.
  function flatten(value: unknown, path = ''): [string, string][] {
    if (typeof value === 'string') return [[path, value]];
    return Object.entries(value as Record<string, unknown>).flatMap(([key, inner]) =>
      flatten(inner, path ? `${path}.${key}` : key),
    );
  }

  it('has the same keys in French, Arabic and English, none empty', () => {
    const keys = flatten(fr).map(([path]) => path);
    expect(flatten(ar).map(([path]) => path)).toEqual(keys);
    expect(flatten(en).map(([path]) => path)).toEqual(keys);
    for (const [, text] of [...flatten(fr), ...flatten(ar), ...flatten(en)]) {
      expect(text.trim()).not.toBe('');
    }
  });

  it('writes every Arabic text with Arabic letters', () => {
    for (const [path, text] of flatten(ar)) {
      expect({ path, arabic: /[\u0600-\u06FF]/.test(text) }).toEqual({ path, arabic: true });
    }
  });

  it('keeps the placeholders in the three languages', () => {
    for (const [path, text] of flatten(fr)) {
      const holes = text.match(/\{\w+\}/g) ?? [];
      const arText = flatten(ar).find(([key]) => key === path)?.[1] ?? '';
      const enText = flatten(en).find(([key]) => key === path)?.[1] ?? '';
      for (const hole of holes) {
        expect(arText).toContain(hole);
        expect(enText).toContain(hole);
      }
    }
  });
});
