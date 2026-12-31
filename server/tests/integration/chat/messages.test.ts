import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, POST } from '@/app/api/bookings/[id]/messages/route';
import { deleteAccount } from '@/lib/account/delete';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, TEST_PASSWORD } from '../../helpers/db';

// The sounds are not written to the disk here: only the rows of the database are real.
vi.mock('@/lib/storage', () => ({
  saveFile: async () => ({ url: `http://phone/api/uploads/voice/${crypto.randomUUID()}.m4a` }),
  deleteFile: async () => {},
}));

// The chat of a booking against the real test database (npm run test:integration): the real
// ownership filter, order, `after` cursor, long text and row lock of MariaDB.

beforeEach(resetDb);
afterAll(disconnectDb);

async function world(status: 'ACCEPTED' | 'CANCELLED' = 'ACCEPTED') {
  const { user: providerUser } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  const { user: client } = await createUser({ name: 'Leila Karoui' });
  const { user: outsider } = await createUser({ name: 'Amine Gharbi' });
  const booking = await prisma.booking.create({
    data: {
      clientId: client.id,
      providerId: profile.id,
      scheduledAt: new Date('2027-01-05T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status,
    },
  });
  return {
    booking,
    client,
    providerUser,
    clientToken: await signToken({ userId: client.id, role: 'CLIENT' }),
    providerToken: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
    outsiderToken: await signToken({ userId: outsider.id, role: 'CLIENT' }),
  };
}

const context = (id: string) => ({ params: Promise.resolve({ id }) });

function request(token: string, bookingId: string, query = '', text?: string) {
  return new Request(`http://localhost/api/bookings/${bookingId}/messages${query}`, {
    method: text === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: text === undefined ? undefined : JSON.stringify({ text }),
  });
}

async function send(token: string, bookingId: string, text: string) {
  return POST(request(token, bookingId, '', text), context(bookingId));
}

async function read(token: string, bookingId: string, query = '') {
  return GET(request(token, bookingId, query), context(bookingId));
}

describe('booking messages (real database)', () => {
  it('lets the two parties talk, and only them', async () => {
    const { booking, client, providerUser, clientToken, providerToken, outsiderToken } =
      await world();
    const long = 'é'.repeat(2000);
    const first = await (await send(clientToken, booking.id, long)).json();
    expect(first.message.text).toBe(long);
    expect((await send(providerToken, booking.id, 'سلام, j’arrive 🙂')).status).toBe(201);

    const all = await (await read(providerToken, booking.id)).json();
    expect(all.items.map((item: { senderId: string }) => item.senderId)).toEqual([
      client.id,
      providerUser.id,
    ]);
    expect(all.items[1].text).toBe('سلام, j’arrive 🙂');

    const newer = await (await read(clientToken, booking.id, `?after=${first.message.id}`)).json();
    expect(newer.items).toHaveLength(1);

    expect((await read(outsiderToken, booking.id)).status).toBe(404);
    expect((await send(outsiderToken, booking.id, 'intrus')).status).toBe(404);
    expect(await prisma.bookingMessage.count()).toBe(2);
  });

  it('refuses a message once the booking is cancelled', async () => {
    const { booking, clientToken } = await world('CANCELLED');
    const response = await send(clientToken, booking.id, 'Bonjour');
    expect(response.status).toBe(409);
    expect((await (await read(clientToken, booking.id)).json()).canSend).toBe(false);
    expect(await prisma.bookingMessage.count()).toBe(0);
  });

  it('stores a voice message and lists it with its sound and length', async () => {
    const { booking, clientToken, providerToken, outsiderToken } = await world();
    const sound = Uint8Array.from([0, 0, 0, 24, ...Buffer.from('ftypM4A '), 0, 0, 0, 0]);
    const voice = (token: string, id = booking.id, durationMs = '7000') => {
      const form = new FormData();
      form.append('audio', new Blob([sound], { type: 'audio/mp4' }), 'voice.m4a');
      form.append('durationMs', durationMs);
      return POST(
        new Request(`http://localhost/api/bookings/${id}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: form,
        }),
        context(id),
      );
    };

    const sent = await voice(clientToken);
    expect(sent.status).toBe(201);
    expect((await voice(outsiderToken)).status).toBe(404);
    expect((await voice(clientToken, booking.id, '999')).status).toBe(400);

    const row = await prisma.bookingMessage.findFirstOrThrow();
    expect(row).toMatchObject({ text: '', audioMs: 7000 });
    expect(row.audioUrl).toMatch(/\/api\/uploads\/voice\/.+\.m4a$/);
    expect(await prisma.bookingMessage.count()).toBe(1);

    const listed = await (await read(providerToken, booking.id)).json();
    expect(listed.items[0]).toMatchObject({ text: '', audioMs: 7000, audioUrl: row.audioUrl });
  });

  it('erases the voice messages of a deleted account', async () => {
    const { booking, client, clientToken } = await world();
    const form = new FormData();
    form.append(
      'audio',
      new Blob([Uint8Array.from([0, 0, 0, 24, ...Buffer.from('ftypM4A '), 0, 0, 0, 0])]),
      'v.m4a',
    );
    form.append('durationMs', '3000');
    await POST(
      new Request(`http://localhost/api/bookings/${booking.id}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${clientToken}` },
        body: form,
      }),
      context(booking.id),
    );
    const stored = await prisma.bookingMessage.findFirstOrThrow();

    const result = await deleteAccount({ id: client.id, role: 'CLIENT' }, TEST_PASSWORD);
    expect(result).toMatchObject({ kind: 'deleted', voiceUrls: [stored.audioUrl] });
    expect(await prisma.bookingMessage.count()).toBe(0);
  });
});
