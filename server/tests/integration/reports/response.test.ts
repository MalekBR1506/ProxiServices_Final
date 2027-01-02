import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as responseRoute } from '@/app/api/reports/[id]/response/route';
import { prisma } from '@/lib/prisma';

import { disconnectDb, resetDb } from '../../helpers/db';
import { disputeWorld, json } from '../../helpers/dispute';

// POST /api/reports/{id}/response against the real test database: only the person the report is about,
// once, within 48 hours of the creation of the report (docs/api-contract.md, "Report response").

beforeEach(resetDb);
afterEach(() => vi.useRealTimers());
afterAll(disconnectDb);

const answer = (token: string | undefined, id: string, body: unknown) =>
  responseRoute(
    new Request(`http://localhost/api/reports/${id}/response`, json(token, 'POST', body)),
    { params: Promise.resolve({ id }) },
  );

const version = { text: 'Je suis venu, le client était absent.' };

describe('POST /api/reports/{id}/response', () => {
  it('saves the version of the provider the client reported, with its photos', async () => {
    const w = await disputeWorld();
    const response = await answer(w.tokens.provider, w.report.id, {
      ...version,
      photos: ['https://cdn.example.tn/a.jpg', '/uploads/b.jpg'],
    });

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = await response.json();
    expect(body.response).toMatchObject({ text: version.text });
    expect(body.response.photos).toEqual(['https://cdn.example.tn/a.jpg', '/uploads/b.jpg']);
    const row = await prisma.reportResponse.findUnique({ where: { reportId: w.report.id } });
    expect(row?.responderId).toBe(w.providerUser.id);
  });

  it('is the other way round when the provider made the report: the client answers', async () => {
    const w = await disputeWorld();
    const report = await prisma.report.create({
      data: {
        reporterId: w.providerUser.id,
        bookingId: w.booking.id,
        reason: 'BEHAVIOUR',
        description: 'Le client a été désagréable.',
      },
    });
    expect((await answer(w.tokens.provider, report.id, version)).status).toBe(404);
    expect((await answer(w.tokens.client, report.id, version)).status).toBe(201);
  });

  it('answers 404 to the author of the report, to a stranger, and for an unknown report', async () => {
    const w = await disputeWorld();
    for (const token of [w.tokens.client, w.tokens.stranger]) {
      const response = await answer(token, w.report.id, version);
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('NOT_FOUND');
    }
    expect((await answer(w.tokens.provider, 'nope', version)).status).toBe(404);
    expect(await prisma.reportResponse.count()).toBe(0);
  });

  it('answers 401 without a token and 403 to an admin', async () => {
    const w = await disputeWorld();
    expect((await answer(undefined, w.report.id, version)).status).toBe(401);
    expect((await answer(w.tokens.admin, w.report.id, version)).status).toBe(403);
    expect(await prisma.reportResponse.count()).toBe(0);
  });

  it('accepts only one answer: the second is a 409 and the first stays', async () => {
    const w = await disputeWorld();
    expect((await answer(w.tokens.provider, w.report.id, version)).status).toBe(201);

    const again = await answer(w.tokens.provider, w.report.id, { text: 'Je change ma version.' });

    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe('RESPONSE_ALREADY_SENT');
    const row = await prisma.reportResponse.findUnique({ where: { reportId: w.report.id } });
    expect(row?.text).toBe(version.text);
  });

  it('is open for 48 hours from the creation of the report, then closed', async () => {
    const w = await disputeWorld(new Date('2027-01-02T10:00:00.000Z'));

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-04T10:00:00.000Z')); // exactly 48 h: still open
    expect((await answer(w.tokens.provider, w.report.id, version)).status).toBe(201);

    const late = await prisma.report.create({
      data: {
        reporterId: w.client.id,
        bookingId: w.booking.id,
        reason: 'QUALITY',
        description: 'Le travail est mal fait.',
        createdAt: new Date('2027-01-02T10:00:00.000Z'),
      },
    });
    vi.setSystemTime(new Date('2027-01-04T10:00:01.000Z')); // one second later
    const response = await answer(w.tokens.provider, late.id, version);
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('RESPONSE_WINDOW_CLOSED');
  });

  it('is closed once an admin closed the report, even inside the 48 hours', async () => {
    const w = await disputeWorld();
    await prisma.report.update({
      where: { id: w.report.id },
      data: { status: 'REJECTED', resolvedAt: new Date() },
    });

    const response = await answer(w.tokens.provider, w.report.id, version);

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('RESPONSE_WINDOW_CLOSED');
  });

  it('refuses a text that is too short or too long, and more than 3 photos', async () => {
    const w = await disputeWorld();
    for (const body of [
      {},
      { text: 'court' },
      { text: 'x'.repeat(1001) },
      { ...version, photos: ['a', 'b', 'c', 'd'].map((n) => `/uploads/${n}.jpg`) },
      { ...version, photos: ['javascript:alert(1)'] },
    ]) {
      expect((await answer(w.tokens.provider, w.report.id, body)).status).toBe(400);
    }
    expect(await prisma.reportResponse.count()).toBe(0);
  });
});
