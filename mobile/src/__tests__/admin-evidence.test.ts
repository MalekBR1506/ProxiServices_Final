import { evidenceStrings } from '@/components/admin/evidence-strings';
import {
  actionError,
  countOrNotAvailable,
  dateOrNotAvailable,
  effectsLines,
  labelOf,
  loadError,
  orNotAvailable,
  pendingField,
  photoLinks,
  ratingLine,
  reportOf,
  respondentLine,
  responseStatusText,
  sideLabel,
  warningsLine,
} from '@/components/admin/evidence-view';
import {
  canDecide,
  dateTimeText,
  decisionBody,
  decisionPath,
  evidencePath,
  needsPerson,
  OUTCOMES,
  readEffects,
  readEvidence,
  reportIdParam,
  safePhotoUrl,
  userIdOf,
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
    case: {
      reportId: 'cm4rp0001',
      respondent: { userId: 'cm4us0002', side: 'PROVIDER' },
      responseDeadline: '2027-01-07T10:00:00.000Z',
      response: {
        text: 'Le client était absent.',
        photos: ['/uploads/porte.jpg'],
        createdAt: '2027-01-05T18:00:00.000Z',
      },
      responseStatus: 'ANSWERED',
      decision: null,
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

  it('builds the path of the route, always with the report', () => {
    expect(evidencePath('cm4bk0001', 'cm4rp0001')).toBe(
      '/api/admin/bookings/cm4bk0001/evidence?reportId=cm4rp0001',
    );
    expect(evidencePath('a/b', 'r&1')).toBe('/api/admin/bookings/a%2Fb/evidence?reportId=r%261');
  });

  it('reads the report id of the link, and nothing for a missing or blank one', () => {
    expect(reportIdParam('cm4rp0001')).toBe('cm4rp0001');
    expect(reportIdParam(' cm4rp0001 ')).toBe('cm4rp0001');
    expect(reportIdParam('')).toBeNull();
    expect(reportIdParam('   ')).toBeNull();
    expect(reportIdParam(undefined)).toBeNull();
    expect(reportIdParam(['a', 'b'])).toBeNull();
  });

  it('reads the case file: the person, the version and its deadline', () => {
    const read = evidence();
    expect(read.case).toEqual({
      reportId: 'cm4rp0001',
      respondent: { userId: 'cm4us0002', side: 'PROVIDER' },
      responseDeadline: '2027-01-07T10:00:00.000Z',
      response: {
        text: 'Le client était absent.',
        photos: ['/uploads/porte.jpg'],
        createdAt: '2027-01-05T18:00:00.000Z',
      },
      responseStatus: 'ANSWERED',
      decision: null,
    });
  });

  it('reads a case with no answer, a decision, or wrong values without guessing', () => {
    const base = ANSWER.evidence;
    const waiting = readEvidence({
      evidence: { ...base, case: { ...base.case, response: null, responseStatus: 'WAITING' } },
    });
    expect(waiting?.case?.response).toBeNull();
    expect(waiting?.case?.responseStatus).toBe('WAITING');
    const decided = readEvidence({
      evidence: {
        ...base,
        case: {
          ...base.case,
          responseStatus: 'NO_ANSWER',
          decision: { outcome: 'WARNING', reason: 'Absent', at: '2027-01-08T09:00:00.000Z' },
        },
      },
    });
    expect(decided?.case?.decision).toEqual({
      outcome: 'WARNING',
      reason: 'Absent',
      at: '2027-01-08T09:00:00.000Z',
    });
    const wrong = readEvidence({
      evidence: {
        ...base,
        case: {
          reportId: 'r',
          respondent: { side: 'ADMIN' },
          response: { text: 3, photos: ['', 4, 'https://x.tn/a.jpg'] },
          responseStatus: 'LATE',
          decision: { outcome: 'BAN' },
        },
      },
    });
    expect(wrong?.case).toEqual({
      reportId: 'r',
      respondent: { userId: null, side: null },
      responseDeadline: null,
      response: { text: '', photos: ['https://x.tn/a.jpg'], createdAt: null },
      responseStatus: null,
      decision: { outcome: null, reason: null, at: null },
    });
    expect(readEvidence({ evidence: { ...base, case: { reportId: '' } } })?.case).toBeNull();
    expect(readEvidence({ evidence: { booking: { id: 'b' } } })?.case).toBeNull();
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
    expect(loadError('MISSING_REPORT', fr)).toBe(fr.missingReport);
    expect(loadError('VALIDATION_ERROR', en)).toBe(en.missingReport);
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

  it('decides in one call to the decision route of #155', () => {
    expect(decisionPath('cm4rp0001')).toBe('/api/admin/reports/cm4rp0001/decision');
    expect(decisionPath('a/b')).toBe('/api/admin/reports/a%2Fb/decision');
    expect(OUTCOMES).toEqual(['NO_ACTION', 'WARNING', 'CREDIT', 'SUSPENSION']);
  });

  it('sends the person only for a warning or a suspension', () => {
    const read = evidence();
    expect(userIdOf(read, 'PROVIDER')).toBe('cm4us0002');
    expect(userIdOf(read, 'CLIENT')).toBe('cm4us0001');
    expect(needsPerson('WARNING')).toBe(true);
    expect(needsPerson('SUSPENSION')).toBe(true);
    expect(needsPerson('NO_ACTION')).toBe(false);
    expect(needsPerson('CREDIT')).toBe(false);
    expect(decisionBody('WARNING', '  Artisan absent ', 'cm4us0002')).toEqual({
      outcome: 'WARNING',
      reason: 'Artisan absent',
      userId: 'cm4us0002',
    });
    expect(decisionBody('NO_ACTION', 'Pas de preuve', 'cm4us0002')).toEqual({
      outcome: 'NO_ACTION',
      reason: 'Pas de preuve',
    });
    expect(decisionBody('CREDIT', 'Retard', 'cm4us0001')).toEqual({
      outcome: 'CREDIT',
      reason: 'Retard',
    });
    expect(decisionBody('SUSPENSION', 'y'.repeat(700), 'u').reason).toHaveLength(500);
  });

  it('decides only with an outcome, a reason of 5 characters and, when needed, a person', () => {
    const draft = { outcome: 'WARNING' as const, reason: 'Absent', userId: 'u' };
    expect(canDecide(draft, false)).toBe(true);
    expect(canDecide(draft, true)).toBe(false);
    expect(canDecide({ ...draft, outcome: null }, false)).toBe(false);
    expect(canDecide({ ...draft, reason: '  abc  ' }, false)).toBe(false);
    expect(canDecide({ ...draft, reason: 'abcde' }, false)).toBe(true);
    expect(canDecide({ ...draft, userId: null }, false)).toBe(false);
    expect(canDecide({ outcome: 'NO_ACTION', reason: 'Rien à redire', userId: null }, false)).toBe(
      true,
    );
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

describe('the version of the other person', () => {
  it('says who the report is about and whether they answered', () => {
    const read = evidence();
    const reportCase = read.case;
    expect(reportCase).not.toBeNull();
    if (reportCase === null) return;
    expect(respondentLine(read, reportCase, fr)).toBe('Artisan : Sami');
    expect(respondentLine(read, reportCase, en)).toBe('Provider: Sami');
    expect(responseStatusText(reportCase, fr)).toBe('Réponse reçue');
    expect(responseStatusText({ ...reportCase, responseStatus: 'WAITING' }, en)).toBe(
      'Waiting for their answer',
    );
    expect(responseStatusText({ ...reportCase, responseStatus: 'NO_ANSWER' }, fr)).toBe(
      'Pas de réponse',
    );
    expect(responseStatusText({ ...reportCase, responseStatus: null }, fr)).toBe('Non disponible');
    expect(
      respondentLine(read, { ...reportCase, respondent: { userId: null, side: null } }, fr),
    ).toBe('Non précisé : Non disponible');
  });

  it('opens a photo only when its link is https', () => {
    expect(safePhotoUrl('https://cdn.depanini.tn/porte.jpg', null)).toBe(
      'https://cdn.depanini.tn/porte.jpg',
    );
    expect(safePhotoUrl('/uploads/porte.jpg', 'https://api.depanini.tn')).toBe(
      'https://api.depanini.tn/uploads/porte.jpg',
    );
    expect(safePhotoUrl('/uploads/porte.jpg', 'http://192.168.1.20:3000')).toBeNull();
    expect(safePhotoUrl('/uploads/porte.jpg', null)).toBeNull();
    expect(safePhotoUrl('http://example.com/a.jpg', null)).toBeNull();
    expect(safePhotoUrl('javascript:alert(1)', null)).toBeNull();
    expect(safePhotoUrl('not a link', null)).toBeNull();
  });

  it('numbers the photos and marks the links that are not opened', () => {
    const read = evidence();
    const reportCase = read.case;
    if (reportCase === null) throw new Error('case expected');
    const withTwo = {
      ...reportCase,
      response: {
        text: 'x',
        createdAt: null,
        photos: ['https://cdn.depanini.tn/a.jpg', 'http://cdn.depanini.tn/b.jpg'],
      },
    };
    expect(photoLinks(withTwo, null, fr)).toEqual([
      {
        key: '0-https://cdn.depanini.tn/a.jpg',
        label: 'Photo 1',
        url: 'https://cdn.depanini.tn/a.jpg',
      },
      {
        key: '1-http://cdn.depanini.tn/b.jpg',
        label: 'Photo 2 : lien non sécurisé, non ouvert',
        url: null,
      },
    ]);
    expect(photoLinks({ ...reportCase, response: null }, null, fr)).toEqual([]);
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
