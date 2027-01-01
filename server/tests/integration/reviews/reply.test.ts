import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { PATCH, POST } from '@/app/api/reviews/[id]/reply/route';
import { GET as listReviews } from '@/app/api/providers/[id]/reviews/route';
import { signToken } from '@/lib/auth/session';
import { REPLY_EDIT_WINDOW_MS } from '@/lib/review/reply-rules';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The reply of a provider to a review, against the real test database (npm run test:integration): the
// rules of docs/api-contract.md, "Reply to a review", with real transactions.

beforeEach(resetDb);
afterAll(disconnectDb);

async function setup() {
  const { user: providerUser } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  const provider = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  const { user: client } = await createUser({ name: 'Leila Karoui' });
  const booking = await prisma.booking.create({
    data: {
      clientId: client.id,
      providerId: provider.id,
      scheduledAt: new Date('2026-12-01T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status: 'COMPLETED',
      completedAt: new Date('2026-12-01T11:00:00.000Z'),
    },
  });
  const review = await prisma.review.create({
    data: {
      bookingId: booking.id,
      clientId: client.id,
      providerId: provider.id,
      rating: 4,
      comment: 'Travail rapide et propre.',
    },
  });
  return { providerUser, provider, client, booking, review };
}

async function call(
  method: typeof POST,
  reviewId: string,
  who: { userId: string; role: 'CLIENT' | 'PROVIDER' } | null,
  body: unknown = { reply: 'Merci pour votre confiance !' },
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (who) headers.Authorization = `Bearer ${await signToken(who)}`;
  return method(
    new Request(`http://localhost/api/reviews/${reviewId}/reply`, {
      method: method === POST ? 'POST' : 'PATCH',
      headers,
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: reviewId }) },
  );
}

const asProvider = (userId: string) => ({ userId, role: 'PROVIDER' as const });
const stored = (id: string) =>
  prisma.review.findUniqueOrThrow({ where: { id }, select: { reply: true, replyAt: true } });
const replyNotifications = () =>
  prisma.notification.findMany({ where: { type: 'REVIEW_REPLIED' } });

describe('the first reply', () => {
  it('is saved with its time, and answers 201 with the review', async () => {
    const { providerUser, review } = await setup();
    const before = Date.now();

    const response = await call(POST, review.id, asProvider(providerUser.id), {
      reply: '  Merci pour votre confiance !  ',
    });

    expect(response.status).toBe(201);
    const { review: body } = await response.json();
    expect(body).toMatchObject({ id: review.id, reply: 'Merci pour votre confiance !' });
    const row = await stored(review.id);
    expect(row.reply).toBe('Merci pour votre confiance !');
    expect(row.replyAt!.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(body.replyAt).toBe(row.replyAt!.toISOString());
  });

  it('tells the client who wrote the review, once, with the provider to open', async () => {
    const { providerUser, client, provider, booking, review } = await setup();

    await call(POST, review.id, asProvider(providerUser.id));

    const notifications = await replyNotifications();
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      userId: client.id,
      title: 'Réponse à votre avis',
      body: 'Sami Trabelsi a répondu à votre avis.',
      data: { bookingId: booking.id, providerId: provider.id },
      readAt: null,
    });
  });

  it('shows under the review on the public list of the provider', async () => {
    const { providerUser, provider, review } = await setup();
    await call(POST, review.id, asProvider(providerUser.id));

    const response = await listReviews(
      new Request(`http://localhost/api/providers/${provider.id}/reviews`),
      { params: Promise.resolve({ id: provider.id }) },
    );

    const { items } = await response.json();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: review.id, reply: 'Merci pour votre confiance !' });
    expect(items[0].replyAt).not.toBeNull();
  });

  it('is refused the second time (409) and the first text stays', async () => {
    const { providerUser, review } = await setup();
    await call(POST, review.id, asProvider(providerUser.id), { reply: 'Première réponse.' });

    const second = await call(POST, review.id, asProvider(providerUser.id), {
      reply: 'Deuxième réponse.',
    });

    expect(second.status).toBe(409);
    expect((await second.json()).error.code).toBe('REPLY_ALREADY_EXISTS');
    expect((await stored(review.id)).reply).toBe('Première réponse.');
    expect(await replyNotifications()).toHaveLength(1);
  });

  it('lets only one of two replies at the same moment through', async () => {
    const { providerUser, review } = await setup();

    const answers = await Promise.all([
      call(POST, review.id, asProvider(providerUser.id), { reply: 'Réponse A.' }),
      call(POST, review.id, asProvider(providerUser.id), { reply: 'Réponse B.' }),
    ]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409]);
    expect(await replyNotifications()).toHaveLength(1);
    expect(['Réponse A.', 'Réponse B.']).toContain((await stored(review.id)).reply);
  });
});

describe('who can reply', () => {
  it('refuses a client (403), someone not logged in (401) and writes nothing', async () => {
    const { client, review } = await setup();

    const asClient = await call(POST, review.id, { userId: client.id, role: 'CLIENT' });
    const nobody = await call(POST, review.id, null);

    expect(asClient.status).toBe(403);
    expect(nobody.status).toBe(401);
    expect(await stored(review.id)).toEqual({ reply: null, replyAt: null });
    expect(await replyNotifications()).toHaveLength(0);
  });

  it('answers 404 to another provider, as for a review that does not exist, and writes nothing', async () => {
    const { review } = await setup();
    const { user: other } = await createUser({ role: 'PROVIDER', name: 'Karim Jlassi' });
    await prisma.providerProfile.create({
      data: {
        userId: other.id,
        bio: 'Électricien.',
        phone: '+21622000000',
        delegation: 'Tunis',
        status: 'APPROVED',
      },
    });

    const stranger = await call(POST, review.id, asProvider(other.id));
    const unknown = await call(POST, 'does-not-exist', asProvider(other.id));

    expect(stranger.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(await stranger.json()).toEqual(await unknown.json());
    expect(await stored(review.id)).toEqual({ reply: null, replyAt: null });
    expect(await replyNotifications()).toHaveLength(0);
  });

  it('does not let another provider change a reply either', async () => {
    const { providerUser, review } = await setup();
    await call(POST, review.id, asProvider(providerUser.id), { reply: 'Première réponse.' });
    const { user: other } = await createUser({ role: 'PROVIDER' });

    const response = await call(PATCH, review.id, asProvider(other.id), { reply: 'Piraté.' });

    expect(response.status).toBe(404);
    expect((await stored(review.id)).reply).toBe('Première réponse.');
  });
});

describe('the body of a reply', () => {
  it.each([
    ['one character', { reply: 'a' }],
    ['501 characters', { reply: 'a'.repeat(501) }],
    ['only spaces', { reply: '     ' }],
    ['a missing reply', {}],
    ['a number', { reply: 42 }],
  ])('refuses %s (400)', async (_name, body) => {
    const { providerUser, review } = await setup();

    const response = await call(POST, review.id, asProvider(providerUser.id), body);

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    expect(await stored(review.id)).toEqual({ reply: null, replyAt: null });
  });

  it('accepts 2 and 500 characters, and Arabic', async () => {
    const { providerUser, review } = await setup();
    expect((await call(POST, review.id, asProvider(providerUser.id), { reply: 'ok' })).status).toBe(
      201,
    );
    expect(
      (await call(PATCH, review.id, asProvider(providerUser.id), { reply: 'a'.repeat(500) }))
        .status,
    ).toBe(200);
    expect(
      (await call(PATCH, review.id, asProvider(providerUser.id), { reply: 'شكرا جزيلا' })).status,
    ).toBe(200);
    expect((await stored(review.id)).reply).toBe('شكرا جزيلا');
  });
});

describe('changing the reply', () => {
  it('works during the 24 hours: new text, same first time, nobody told again', async () => {
    const { providerUser, review } = await setup();
    await call(POST, review.id, asProvider(providerUser.id), { reply: 'Première réponse.' });
    const first = (await stored(review.id)).replyAt!;

    const response = await call(PATCH, review.id, asProvider(providerUser.id), {
      reply: 'Réponse corrigée.',
    });

    expect(response.status).toBe(200);
    expect((await response.json()).review.reply).toBe('Réponse corrigée.');
    const row = await stored(review.id);
    expect(row.reply).toBe('Réponse corrigée.');
    expect(row.replyAt!.getTime()).toBe(first.getTime());
    expect(await replyNotifications()).toHaveLength(1);
  });

  it('is still allowed just inside the 24 hours and refused just after (409)', async () => {
    const { providerUser, review } = await setup();
    await call(POST, review.id, asProvider(providerUser.id), { reply: 'Première réponse.' });

    await prisma.review.update({
      where: { id: review.id },
      data: { replyAt: new Date(Date.now() - REPLY_EDIT_WINDOW_MS + 60_000) },
    });
    expect((await call(PATCH, review.id, asProvider(providerUser.id))).status).toBe(200);

    await prisma.review.update({
      where: { id: review.id },
      data: { replyAt: new Date(Date.now() - REPLY_EDIT_WINDOW_MS - 60_000) },
    });
    const late = await call(PATCH, review.id, asProvider(providerUser.id), {
      reply: 'Trop tard.',
    });
    expect(late.status).toBe(409);
    expect((await late.json()).error.code).toBe('REPLY_EDIT_EXPIRED');
    expect((await stored(review.id)).reply).toBe('Merci pour votre confiance !');
  });

  it('is refused (409) while there is no reply to change', async () => {
    const { providerUser, review } = await setup();

    const response = await call(PATCH, review.id, asProvider(providerUser.id));

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('REPLY_NOT_FOUND');
    expect(await stored(review.id)).toEqual({ reply: null, replyAt: null });
  });
});
