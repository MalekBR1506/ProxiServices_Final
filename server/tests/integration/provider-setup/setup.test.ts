import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET, PATCH } from '@/app/api/provider/setup/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The set-up progress against the real test database: the lazy row, the partial update, the
// computed setupComplete and the cascade.

beforeEach(resetDb);
afterAll(disconnectDb);

// A provider with no zone, no trade and no hours yet, so nothing counts as already done (see
// withExistingData in lib/provider-setup/rules.ts); `delegation` gives a zone.
async function provider(delegation = '') {
  const { user } = await createUser({ role: 'PROVIDER' });
  const profile = await prisma.providerProfile.create({
    data: { userId: user.id, bio: 'Plombier.', phone: '+21698765432', delegation },
  });
  const token = await signToken({ userId: user.id, role: 'PROVIDER' });
  return { user, profile, token };
}

const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
});
const get = (token: string) =>
  GET(new Request('http://localhost/api/provider/setup', { headers: headers(token) }));
const patch = (token: string, body: unknown) =>
  PATCH(
    new Request('http://localhost/api/provider/setup', {
      method: 'PATCH',
      headers: headers(token),
      body: JSON.stringify(body),
    }),
  );

describe('/api/provider/setup (real database)', () => {
  it('GET shows an empty progress and does not create a row', async () => {
    const { token } = await provider();

    const response = await get(token);
    const { setup } = await response.json();

    expect(response.status).toBe(200);
    expect(setup.setupComplete).toBe(false);
    expect(setup.currentStep).toBe('TRADES');
    expect(await prisma.providerSetup.count()).toBe(0);
  });

  it('PATCH saves the steps, keeps the others, and becomes complete with the 3 required steps', async () => {
    const { token, profile } = await provider();

    let body = await (
      await patch(token, { steps: { trades: 'DONE' }, currentStep: 'ZONE' })
    ).json();
    expect(body.setup.requiredDone).toBe(1);
    expect(body.setup.currentStep).toBe('ZONE');
    expect(body.setup.setupComplete).toBe(false);

    await patch(token, {
      steps: { zone: 'DONE', photoBio: 'SKIPPED' },
      currentStep: 'AVAILABILITY',
    });
    expect((await (await get(token)).json()).setup.setupComplete).toBe(false);

    body = await (await patch(token, { steps: { availability: 'DONE' } })).json();
    expect(body.setup.setupComplete).toBe(true);
    expect(body.setup.skippedSteps).toEqual(['PHOTO_BIO']);
    expect(body.setup.currentStep).toBe('AVAILABILITY');

    const row = await prisma.providerSetup.findUniqueOrThrow({ where: { providerId: profile.id } });
    expect(row.tradesStatus).toBe('DONE');
    expect(await prisma.providerSetup.count()).toBe(1);
  });

  it('PATCH can put a step back to PENDING', async () => {
    const { token } = await provider();
    await patch(token, { steps: { trades: 'DONE', zone: 'DONE', availability: 'DONE' } });

    const body = await (await patch(token, { steps: { zone: 'PENDING' } })).json();

    expect(body.setup.setupComplete).toBe(false);
  });

  it('PATCH refuses a required step skipped, an empty body and unknown fields', async () => {
    const { token } = await provider();

    for (const body of [{ steps: { zone: 'SKIPPED' } }, {}, { setupComplete: true }]) {
      const response = await patch(token, body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.providerSetup.count()).toBe(0);
  });

  it('refuses a client and a visitor, and keeps every provider apart', async () => {
    const { token: clientToken } = await (async () => {
      const { user } = await createUser();
      return { token: await signToken({ userId: user.id, role: 'CLIENT' }) };
    })();
    expect((await get(clientToken)).status).toBe(403);
    expect((await GET(new Request('http://localhost/api/provider/setup'))).status).toBe(401);

    const a = await provider();
    const b = await provider();
    await patch(a.token, { steps: { trades: 'DONE' } });
    expect((await (await get(b.token)).json()).setup.requiredDone).toBe(0);
  });

  it('treats a provider with a trade, a zone and hours as set up, with no row', async () => {
    const { token, profile } = await provider('Ben Arous');
    const category = await prisma.category.create({
      data: {
        slug: 'plumbing',
        nameFr: 'Plomberie',
        nameAr: 'سباكة',
        nameEn: 'Plumbing',
        icon: 'water',
      },
    });
    await prisma.providerProfile.update({
      where: { id: profile.id },
      data: { categories: { connect: { id: category.id } } },
    });
    await prisma.weeklyAvailability.create({
      data: { providerId: profile.id, weekday: 1, startMinute: 540, endMinute: 1080 },
    });

    const { setup } = await (await get(token)).json();

    expect(setup.setupComplete).toBe(true);
    expect(setup.requiredDone).toBe(3);
    expect(setup.steps.map((step: { status: string }) => step.status)).toEqual([
      'DONE',
      'DONE',
      'DONE',
      'PENDING',
      'PENDING',
    ]);
    expect(await prisma.providerSetup.count()).toBe(0);
  });

  it('only asks for what is missing: with a trade and a zone, the hours come next', async () => {
    const { token, profile } = await provider('La Marsa');
    const category = await prisma.category.create({
      data: {
        slug: 'plumbing',
        nameFr: 'Plomberie',
        nameAr: 'سباكة',
        nameEn: 'Plumbing',
        icon: 'water',
      },
    });
    await prisma.providerProfile.update({
      where: { id: profile.id },
      data: { categories: { connect: { id: category.id } } },
    });

    const { setup } = await (await get(token)).json();

    expect(setup.setupComplete).toBe(false);
    expect(setup.requiredDone).toBe(2);
    expect(setup.currentStep).toBe('AVAILABILITY');
    expect(
      (await (await patch(token, { steps: { photoBio: 'SKIPPED' } })).json()).setup.requiredDone,
    ).toBe(2);
  });

  it('a provider with no trade, no zone and no hours is not set up', async () => {
    const { token } = await provider('');
    expect((await (await get(token)).json()).setup.setupComplete).toBe(false);
  });

  it('deletes the progress with the provider profile', async () => {
    const { token, profile } = await provider();
    await patch(token, { steps: { trades: 'DONE' } });

    await prisma.providerProfile.delete({ where: { id: profile.id } });

    expect(await prisma.providerSetup.count()).toBe(0);
  });

  it('answers 404 for a provider account that has no profile', async () => {
    const { user } = await createUser({ role: 'PROVIDER' });
    const token = await signToken({ userId: user.id, role: 'PROVIDER' });

    for (const response of [await get(token), await patch(token, { steps: { trades: 'DONE' } })]) {
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('NOT_FOUND');
    }
    expect(await prisma.providerSetup.count()).toBe(0);
  });

  it('refuses a body that is not a JSON object and a wrong type', async () => {
    const { token } = await provider();

    for (const body of [[], 'x', null, { steps: 'DONE' }, { currentStep: 3 }]) {
      expect((await patch(token, body)).status).toBe(400);
    }
    expect(await prisma.providerSetup.count()).toBe(0);
  });

  it('two PATCH at the same moment keep one row', async () => {
    const { token, profile } = await provider();

    await Promise.all([
      patch(token, { steps: { trades: 'DONE' } }),
      patch(token, { steps: { zone: 'DONE' } }),
    ]);

    expect(await prisma.providerSetup.count({ where: { providerId: profile.id } })).toBe(1);
  });
});
