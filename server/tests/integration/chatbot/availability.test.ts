import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST } from '@/app/api/chat/route';
import { suggestAvailableProviders } from '@/lib/chatbot/suggestions';
import { signToken } from '@/lib/auth/session';
import { tunisDay, weekdayOf } from '@/lib/booking/slots';
import { prisma } from '@/lib/prisma';
import { resetRateLimits } from '@/lib/rate-limit';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// "Waktech ?": the providers that are free when the client says Tawa, Lyoum or Ghodwa, against the real
// test database (npm run test:integration). No model is called: a chip sends `when` and `category`.

beforeEach(async () => {
  await resetDb();
  resetRateLimits();
});
afterAll(disconnectDb);

async function category() {
  return prisma.category.create({
    data: {
      slug: 'plumbing',
      nameFr: 'Plomberie',
      nameAr: 'سباكة',
      nameEn: 'Plumbing',
      icon: 'droplet',
    },
  });
}

async function provider(name: string, categoryId: string, openAllDay: boolean) {
  const { user } = await createUser({ role: 'PROVIDER', name });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Plombier',
      phone: '+21622123456',
      delegation: 'Tunis',
      status: 'APPROVED',
      categories: { connect: { id: categoryId } },
      services: { create: [{ title: 'Fuite', description: 'x', categoryId, priceMin: 40 }] },
    },
  });
  if (openAllDay) {
    // Every weekday, all day: the test does not depend on the day it runs.
    await prisma.weeklyAvailability.createMany({
      data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        providerId: profile.id,
        weekday,
        startMinute: 0,
        endMinute: 1440,
      })),
    });
  }
  return profile;
}

// Noon in Tunis, so "today" and "tomorrow" have slots left.
const NOON = new Date('2026-12-23T11:00:00.000Z');

describe('suggestAvailableProviders', () => {
  it('keeps only the providers who are free, for today and tomorrow', async () => {
    const cat = await category();
    const free = await provider('Free Plombier', cat.id, true);
    await provider('No hours Plombier', cat.id, false);

    for (const when of ['today', 'tomorrow'] as const) {
      const { providers, nextFreeAt } = await suggestAvailableProviders(
        'plumbing',
        when,
        undefined,
        NOON,
      );
      expect(providers.map((p) => p.id)).toEqual([free.id]);
      expect(providers[0].freeAt).not.toBeNull();
      expect(nextFreeAt).toBeNull();
    }
  });

  it('is free "now" at the next slot, and not when a booking holds it', async () => {
    const cat = await category();
    const p = await provider('Free Plombier', cat.id, true);
    const first = await suggestAvailableProviders('plumbing', 'now', undefined, NOON);
    expect(first.providers.map((x) => x.id)).toEqual([p.id]);

    const { user: client } = await createUser();
    await prisma.booking.create({
      data: {
        clientId: client.id,
        providerId: p.id,
        scheduledAt: new Date(first.providers[0].freeAt as string),
        status: 'ACCEPTED',
        address: 'Rue 1, Tunis',
        description: 'Fuite',
      },
    });
    const second = await suggestAvailableProviders('plumbing', 'now', undefined, NOON);
    expect(second.providers).toEqual([]);
    // Nobody is free now: the nearest free time is the slot after the booked one.
    expect(second.nextFreeAt).not.toBeNull();
    expect(second.nextFreeAt!.getTime()).toBeGreaterThan(
      new Date(first.providers[0].freeAt as string).getTime(),
    );
  });

  it('gives nobody and no time when nobody has hours this week', async () => {
    const cat = await category();
    await provider('No hours Plombier', cat.id, false);
    const result = await suggestAvailableProviders('plumbing', 'today', undefined, NOON);
    expect(result).toEqual({ providers: [], nextFreeAt: null });
  });

  it('flexible filters nothing', async () => {
    const cat = await category();
    await provider('No hours Plombier', cat.id, false);
    const result = await suggestAvailableProviders('plumbing', 'flexible', undefined, NOON);
    expect(result.providers).toHaveLength(1);
  });
});

describe('POST /api/chat with a "Waktech ?" chip', () => {
  async function chip(body: Record<string, unknown>) {
    const { user } = await createUser();
    const token = await signToken({ userId: user.id, role: 'CLIENT' });
    const response = await POST(
      new Request('http://localhost/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      }),
    );
    return {
      response,
      json: (await response.clone().json()) as {
        action: string;
        reply: string;
        conversationId: string;
        providers: { id: string }[];
        whenChips: { question: string; options: unknown[] } | null;
      },
    };
  }

  it('answers with the free providers and the chips, without a model', async () => {
    const cat = await category();
    const free = await provider('Free Plombier', cat.id, true);
    await provider('No hours Plombier', cat.id, false);

    const { response, json } = await chip({
      message: 'Ghodwa',
      when: 'tomorrow',
      category: 'plumbing',
      language: 'derja',
    });

    expect(response.status).toBe(200);
    expect(json.action).toBe('suggest_providers');
    expect(json.providers.map((p) => p.id)).toEqual([free.id]);
    expect(json.reply).toContain('fadhyin');
    expect(json.whenChips?.question).toBe('Waktech ?');
    expect(json.whenChips?.options).toHaveLength(4);
    // The two messages of the chip are saved in the conversation.
    expect(await prisma.chatMessage.count({ where: { conversationId: json.conversationId } })).toBe(
      2,
    );
  });

  it('says nobody is free, in the language of the client, and offers no list', async () => {
    const cat = await category();
    await provider('No hours Plombier', cat.id, false);
    const { json } = await chip({
      message: 'Demain',
      when: 'tomorrow',
      category: 'plumbing',
      language: 'fr',
    });
    expect(json.action).toBe('answer');
    expect(json.providers).toEqual([]);
    expect(json.reply).toContain("Personne n'est libre");
    expect(json.whenChips).toBeNull();
  });

  it('refuses a "when" without a category, and an unknown "when"', async () => {
    const a = await chip({ message: 'Tawa', when: 'now' });
    expect(a.response.status).toBe(400);
    const b = await chip({ message: 'Tawa', when: 'yesterday', category: 'plumbing' });
    expect(b.response.status).toBe(400);
  });
});

describe('the helpers of the tests', () => {
  it('weekday and day of Tunis are what the availability reads', () => {
    expect(tunisDay(NOON)).toBe('2026-12-23');
    expect(weekdayOf('2026-12-23')).toBe(3);
  });
});
