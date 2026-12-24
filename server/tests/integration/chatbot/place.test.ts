import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST } from '@/app/api/chat/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { resetRateLimits } from '@/lib/rate-limit';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The place of the search ("Fi Ben Arous, sa7 ?") against the real test database. The model is not
// available in the tests (no key), so the keyword fallback answers: "fuite" gives the plumbers.

beforeEach(async () => {
  await resetDb();
  resetRateLimits();
});
afterAll(disconnectDb);

type Answer = {
  action: string;
  providers: { id: string; distanceKm: number | null }[];
  place: { governorate: string; name: string; text: string; changeLabel: string } | null;
};

async function chat(body: Record<string, unknown>) {
  const { user } = await createUser();
  const token = await signToken({ userId: user.id, role: 'CLIENT' });
  const response = await POST(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
  );
  return { response, json: (await response.json()) as Answer };
}

async function plumber(name: string, latitude: number, longitude: number) {
  const category = await prisma.category.upsert({
    where: { slug: 'plumbing' },
    update: {},
    create: {
      slug: 'plumbing',
      nameFr: 'Plomberie',
      nameAr: 'سباكة',
      nameEn: 'Plumbing',
      icon: 'droplet',
    },
  });
  const { user } = await createUser({ role: 'PROVIDER', name });
  return prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Plombier',
      phone: '+21622123456',
      area: 'x',
      latitude,
      longitude,
      status: 'APPROVED',
      categories: { connect: { id: category.id } },
      services: { create: [{ title: 'Fuite', description: 'x', categoryId: category.id }] },
    },
  });
}

describe('POST /api/chat: the place of the search', () => {
  it('searches near the saved position and says the governorate in one line', async () => {
    await plumber('Plombier Ben Arous', 36.7531, 10.2189);
    const { json } = await chat({ message: 'fuite fel robinet', lat: 36.76, lng: 10.22 });

    expect(json.action).toBe('suggest_providers');
    expect(json.providers).toHaveLength(1);
    expect(json.providers[0].distanceKm).not.toBeNull();
    expect(json.place).toMatchObject({ governorate: 'BEN_AROUS', name: 'Ben Arous' });
    expect(json.place?.text).toBe('Fi Ben Arous, sa7 ?');
    expect(json.place?.changeLabel).toBe('Beddel');
  });

  it('changes the place with a governorate: the capital becomes the position', async () => {
    await plumber('Plombier Sfax', 34.7406, 10.7603);
    // The client is in Tunis, no provider there; they change the place to Sfax.
    const near = await chat({ message: 'fuite fel robinet', lat: 36.8065, lng: 10.1815 });
    expect(near.json.providers).toEqual([]);

    const changed = await chat({ message: 'fuite fel robinet', governorate: 'SFAX' });
    expect(changed.json.providers).toHaveLength(1);
    expect(changed.json.place?.governorate).toBe('SFAX');
  });

  it('gives no place without a position, and refuses an unknown governorate', async () => {
    await plumber('Plombier Ben Arous', 36.7531, 10.2189);
    const without = await chat({ message: 'fuite fel robinet' });
    expect(without.json.place).toBeNull();

    const bad = await chat({ message: 'fuite', governorate: 'ATLANTIS' });
    expect(bad.response.status).toBe(400);
  });
});
