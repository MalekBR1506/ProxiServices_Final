import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as block } from '@/app/api/bookings/[id]/chat/block/route';
import { GET, POST } from '@/app/api/bookings/[id]/messages/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// One conversation per client and provider (R36) against the real test database (npm run
// test:integration): the unique index of the pair, the foreign keys, and the two statements of the
// migration that gave every existing message its conversation.

beforeEach(resetDb);
afterAll(disconnectDb);

const MIGRATION = join(
  process.cwd(),
  'prisma/migrations/20270102140000_add_direct_conversations/migration.sql',
);

// The INSERT and the UPDATE of the migration, exactly as written in the file.
function fillStatements(): string[] {
  // The comment lines go first: a comment may hold a ";".
  const sql = readFileSync(MIGRATION, 'utf8')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  const statements = sql
    .split(';')
    .map((part) => part.trim())
    .filter((part) => /^(INSERT INTO `direct_conversations`|UPDATE `booking_messages`)/.test(part));
  expect(statements).toHaveLength(2);
  return statements;
}

async function provider(name: string) {
  const { user } = await createUser({ role: 'PROVIDER', name });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  return { user, profile };
}

function booking(
  clientId: string,
  providerId: string,
  status: 'ACCEPTED' | 'COMPLETED',
  day: number,
) {
  return prisma.booking.create({
    data: {
      clientId,
      providerId,
      scheduledAt: new Date(Date.UTC(2027, 0, day, 9)),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite sous l’évier.',
      status,
      createdAt: new Date(Date.UTC(2026, 11, day, 9)),
    },
  });
}

const context = (id: string) => ({ params: Promise.resolve({ id }) });
const auth = (token: string) => ({
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
});

async function send(token: string, bookingId: string, text: string) {
  return POST(
    new Request(`http://localhost/api/bookings/${bookingId}/messages`, {
      method: 'POST',
      headers: auth(token),
      body: JSON.stringify({ text }),
    }),
    context(bookingId),
  );
}

async function texts(token: string, bookingId: string): Promise<string[]> {
  const response = await GET(
    new Request(`http://localhost/api/bookings/${bookingId}/messages`, { headers: auth(token) }),
    context(bookingId),
  );
  return ((await response.json()).items as { text: string }[]).map((item) => item.text);
}

describe('one conversation per client and provider (real database)', () => {
  it('continues the conversation in a new booking and blocks the client in all of them', async () => {
    const sami = await provider('Sami Trabelsi');
    const { user: client } = await createUser({ name: 'Leila Karoui' });
    const first = await booking(client.id, sami.profile.id, 'ACCEPTED', 1);
    const second = await booking(client.id, sami.profile.id, 'ACCEPTED', 2);
    const clientToken = await signToken({ userId: client.id, role: 'CLIENT' });
    const providerToken = await signToken({ userId: sami.user.id, role: 'PROVIDER' });

    expect((await send(clientToken, first.id, 'Première réservation')).status).toBe(201);
    expect((await send(providerToken, second.id, 'Deuxième, même conversation')).status).toBe(201);

    const conversations = await prisma.directConversation.findMany();
    expect(conversations).toHaveLength(1);
    const messages = await prisma.bookingMessage.findMany();
    expect(messages).toHaveLength(2);
    const byText = new Map(messages.map((row) => [row.text, row]));
    expect(byText.get('Première réservation')).toMatchObject({
      bookingId: first.id,
      conversationId: conversations[0].id,
    });
    expect(byText.get('Deuxième, même conversation')).toMatchObject({
      bookingId: second.id,
      conversationId: conversations[0].id,
    });
    expect(await texts(clientToken, first.id)).toEqual([
      'Première réservation',
      'Deuxième, même conversation',
    ]);

    const blocked = await block(
      new Request(`http://localhost/api/bookings/${second.id}/chat/block`, {
        method: 'POST',
        headers: auth(providerToken),
      }),
      context(second.id),
    );
    expect(blocked.status).toBe(200);
    expect((await send(clientToken, first.id, 'Bloqué ?')).status).toBe(403);
    expect((await send(providerToken, first.id, 'Le prestataire écrit encore')).status).toBe(201);
  });

  it('refuses a second conversation for the same two people', async () => {
    const sami = await provider('Sami Trabelsi');
    const { user: client } = await createUser({ name: 'Leila Karoui' });
    await prisma.directConversation.create({
      data: { clientId: client.id, providerId: sami.profile.id },
    });
    await expect(
      prisma.directConversation.create({
        data: { clientId: client.id, providerId: sami.profile.id },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('the migration 20270102140000_add_direct_conversations', () => {
  it('gives every existing message the conversation of its booking, one per pair', async () => {
    const sami = await provider('Sami Trabelsi');
    const nour = await provider('Nour Ben Ali');
    const { user: leila } = await createUser({ name: 'Leila Karoui' });
    const { user: amine } = await createUser({ name: 'Amine Gharbi' });
    const leilaSami1 = await booking(leila.id, sami.profile.id, 'COMPLETED', 3);
    const leilaSami2 = await booking(leila.id, sami.profile.id, 'ACCEPTED', 5);
    const leilaNour = await booking(leila.id, nour.profile.id, 'ACCEPTED', 4);
    await booking(amine.id, sami.profile.id, 'ACCEPTED', 6);

    // Messages as the old code wrote them: no conversation.
    for (const [bookingId, senderId, text] of [
      [leilaSami1.id, leila.id, 'Ancien 1'],
      [leilaSami2.id, sami.user.id, 'Ancien 2'],
      [leilaNour.id, leila.id, 'Ancien 3'],
    ]) {
      await prisma.bookingMessage.create({ data: { bookingId, senderId, text } });
    }

    for (const statement of fillStatements()) await prisma.$executeRawUnsafe(statement);

    // One conversation per pair that has a booking (the pair without a message gets one too), dated
    // at the first booking of the pair.
    const conversations = await prisma.directConversation.findMany();
    expect(conversations).toHaveLength(3);
    const leilaSami = conversations.find(
      (row) => row.clientId === leila.id && row.providerId === sami.profile.id,
    )!;
    expect(leilaSami.createdAt.toISOString()).toBe(leilaSami1.createdAt.toISOString());
    expect(leilaSami.blockedAt).toBeNull();

    // Every message is kept, with its booking, and linked to the conversation of its pair.
    const messages = await prisma.bookingMessage.findMany({ orderBy: { text: 'asc' } });
    expect(messages.map((row) => row.text)).toEqual(['Ancien 1', 'Ancien 2', 'Ancien 3']);
    expect(messages[0].conversationId).toBe(leilaSami.id);
    expect(messages[1].conversationId).toBe(leilaSami.id);
    expect(messages[2].conversationId).not.toBe(leilaSami.id);
    expect(messages.every((row) => row.conversationId !== null)).toBe(true);

    // The app then shows the old history of both bookings in one chat.
    const leilaToken = await signToken({ userId: leila.id, role: 'CLIENT' });
    expect(await texts(leilaToken, leilaSami2.id)).toEqual(['Ancien 1', 'Ancien 2']);
  });
});
