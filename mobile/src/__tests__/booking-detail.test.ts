import {
  bookingDetailPath,
  detailAccessibilityLabel,
  detailErrorMessage,
  canShowClientPhone,
  historySteps,
  mapsUrl,
  phoneLabel,
  telUrl,
} from '@/lib/booking-detail';

const dates = {
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-09T10:00:00.000Z',
  acceptedAt: null as string | null,
  onTheWayAt: null as string | null,
  startedAt: null as string | null,
  completedAt: null as string | null,
};

describe('historySteps', () => {
  it('shows a new request with the next steps still to come', () => {
    const steps = historySteps({ ...dates, status: 'PENDING' });
    expect(steps.map((step) => [step.key, step.state])).toEqual([
      ['PENDING', 'current'],
      ['ACCEPTED', 'todo'],
      ['ON_THE_WAY', 'todo'],
      ['IN_PROGRESS', 'todo'],
      ['COMPLETED', 'todo'],
    ]);
    expect(steps[0].at).toBe(dates.createdAt);
    expect(steps[1].at).toBeNull();
  });

  it('marks the steps done up to the current one, with their dates', () => {
    const steps = historySteps({
      ...dates,
      status: 'IN_PROGRESS',
      acceptedAt: '2026-12-02T09:00:00.000Z',
      startedAt: '2026-12-08T09:00:00.000Z',
    });
    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'current', 'todo']);
    expect(steps[1].at).toBe('2026-12-02T09:00:00.000Z');
    expect(steps[2].at).toBe('2026-12-08T09:00:00.000Z');
    expect(steps[3].at).toBeNull();
  });

  it('shows a finished job with every step dated', () => {
    const steps = historySteps({
      ...dates,
      status: 'COMPLETED',
      acceptedAt: '2026-12-02T09:00:00.000Z',
      startedAt: '2026-12-08T09:00:00.000Z',
      completedAt: '2026-12-08T11:00:00.000Z',
    });
    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'done', 'done']);
    expect(steps.every((step) => step.at !== null)).toBe(true);
  });

  it('stops a declined request at its end, dated by the last change', () => {
    const steps = historySteps({ ...dates, status: 'DECLINED' });
    expect(steps.map((step) => [step.label, step.state])).toEqual([
      ['Demande envoyée', 'done'],
      ['Demande refusée', 'current'],
    ]);
    expect(steps[1].at).toBe(dates.updatedAt);
  });

  it('keeps the accepted step of a booking cancelled after it was accepted', () => {
    const accepted = historySteps({
      ...dates,
      status: 'CANCELLED',
      acceptedAt: '2026-12-02T09:00:00.000Z',
    });
    expect(accepted.map((step) => step.key)).toEqual(['PENDING', 'ACCEPTED', 'CANCELLED']);
    const waiting = historySteps({ ...dates, status: 'CANCELLED' });
    expect(waiting.map((step) => step.key)).toEqual(['PENDING', 'CANCELLED']);
    expect(waiting[1].label).toBe('Réservation annulée');
  });
});

describe('historySteps with the provider on the way', () => {
  const onTheWay = {
    ...dates,
    status: 'ON_THE_WAY' as const,
    acceptedAt: '2026-12-02T09:00:00.000Z',
    onTheWayAt: '2026-12-08T08:30:00.000Z',
  };

  it('shows the step as the current one, with its date', () => {
    const steps = historySteps(onTheWay);
    expect(steps.map((step) => [step.key, step.state])).toEqual([
      ['PENDING', 'done'],
      ['ACCEPTED', 'done'],
      ['ON_THE_WAY', 'current'],
      ['IN_PROGRESS', 'todo'],
      ['COMPLETED', 'todo'],
    ]);
    expect(steps[2].at).toBe('2026-12-08T08:30:00.000Z');
  });

  it('keeps the step once the work started, and hides it when the provider never left', () => {
    const started = historySteps({
      ...onTheWay,
      status: 'IN_PROGRESS',
      startedAt: dates.updatedAt,
    });
    expect(started.map((step) => step.key)).toContain('ON_THE_WAY');
    const skipped = historySteps({
      ...dates,
      status: 'IN_PROGRESS',
      acceptedAt: '2026-12-02T09:00:00.000Z',
      startedAt: dates.updatedAt,
    });
    expect(skipped.map((step) => step.key)).not.toContain('ON_THE_WAY');
  });

  it('keeps the step of a booking cancelled while the provider was on the way', () => {
    const steps = historySteps({ ...onTheWay, status: 'CANCELLED' });
    expect(steps.map((step) => step.key)).toEqual([
      'PENDING',
      'ACCEPTED',
      'ON_THE_WAY',
      'CANCELLED',
    ]);
  });

  it('shows the phone of the client while the provider is on the way', () => {
    expect(canShowClientPhone('ON_THE_WAY')).toBe(true);
  });
});

describe('links', () => {
  it('builds a tel link from a phone number', () => {
    expect(telUrl('+21622123456')).toBe('tel:+21622123456');
    expect(telUrl('+216 22 123 456')).toBe('tel:+21622123456');
    expect(telUrl('22-123-456')).toBe('tel:22123456');
  });

  it('has no link when there is no number', () => {
    expect(telUrl(null)).toBeNull();
    expect(telUrl('')).toBeNull();
    expect(telUrl(' - ')).toBeNull();
  });

  it('writes a Tunisian number with spaces, and leaves another one alone', () => {
    expect(phoneLabel('+21622123456')).toBe('+216 22 123 456');
    expect(phoneLabel('+33612345678')).toBe('+33612345678');
  });

  it('builds a maps search with the address encoded', () => {
    expect(mapsUrl('17 Avenue de la Liberté, Ben Arous')).toBe(
      'https://www.google.com/maps/search/?api=1&query=17%20Avenue%20de%20la%20Libert%C3%A9%2C%20Ben%20Arous',
    );
    expect(mapsUrl('  Rue A & B ')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Rue%20A%20%26%20B',
    );
  });
});

describe('texts', () => {
  it('builds the path and the labels', () => {
    expect(bookingDetailPath('a b')).toBe('/api/bookings/a%20b');
    expect(detailAccessibilityLabel({ client: { name: 'Amine Gharbi' } })).toBe(
      'Voir le détail de la réservation de Amine Gharbi',
    );
  });

  it('has a text for a booking that does not exist, and uses the shared texts for the rest', () => {
    expect(detailErrorMessage('NOT_FOUND')).toBe('Cette réservation est introuvable.');
    expect(detailErrorMessage('NETWORK_ERROR')).toContain('serveur');
  });
});

describe('canShowClientPhone', () => {
  it('shows the number only from the acceptance on', () => {
    expect(
      ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'].every((s) => canShowClientPhone(s as never)),
    ).toBe(true);
    expect(['PENDING', 'DECLINED', 'CANCELLED'].some((s) => canShowClientPhone(s as never))).toBe(
      false,
    );
  });
});

describe('the history of an expired request', () => {
  it('stops at the expiry', () => {
    const steps = historySteps({ ...dates, status: 'EXPIRED', acceptedAt: null });
    expect(steps.map((step) => step.label)).toEqual(['Demande envoyée', 'Demande expirée']);
    expect(steps[1].at).toBe(dates.updatedAt);
  });
});
