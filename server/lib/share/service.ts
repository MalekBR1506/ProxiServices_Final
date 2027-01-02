import { prisma } from '@/lib/prisma';
import { listedWhere } from '@/lib/search/listed';

import { isSlug, makeSlug } from './slug';

// The share link of a provider (R34, docs/api-contract.md "Share link").

const TRIES = 5;

function isUniqueClash(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

export type MyShare = { slug: string };

// The card of the provider: the slug, and the number of clients who came through the link.
export type MyShareCard = MyShare & { referralCount: number };

// The slug of the logged-in provider, made on first use. Null when the user has no provider profile.
// Two requests at the same moment, or a slug already taken, are retried with a new random end; only
// a profile with no slug yet is written, so a slug never changes once it is given.
export async function ensureShareSlug(
  userId: string,
  random: () => number = Math.random,
): Promise<MyShare | null> {
  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    const profile = await prisma.providerProfile.findUnique({
      where: { userId },
      select: { id: true, shareSlug: true, user: { select: { name: true } } },
    });
    if (profile === null) return null;
    if (profile.shareSlug !== null) return { slug: profile.shareSlug };

    try {
      await prisma.providerProfile.updateMany({
        where: { id: profile.id, shareSlug: null },
        data: { shareSlug: makeSlug(profile.user.name, random) },
      });
    } catch (error) {
      if (!isUniqueClash(error)) throw error;
    }
  }
  throw new Error('Could not give the provider a share slug.');
}

// The slug of the logged-in provider (made on first use) and how many clients came through the link.
export async function getMyShare(userId: string): Promise<MyShareCard | null> {
  const share = await ensureShareSlug(userId);
  if (share === null) return null;
  const referralCount = await prisma.providerReferral.count({
    where: { provider: { userId } },
  });
  return { ...share, referralCount };
}

// A logged-in user opened a share link. For a client, the visit is kept once per provider (the first
// one): it is what the card counts. A provider or an admin who opens a link is not counted, and neither
// is a provider opening their own link (only clients are). Answers the provider, or null when the link
// points to nobody.
export async function visitSharedProvider(
  slug: string,
  user: { id: string; role: string },
): Promise<{ providerId: string; counted: boolean } | null> {
  const found = await findSharedProvider(slug);
  if (found === null) return null;
  if (user.role !== 'CLIENT') return { providerId: found.providerId, counted: false };

  try {
    await prisma.providerReferral.create({
      data: { providerId: found.providerId, clientId: user.id },
    });
    return { providerId: found.providerId, counted: true };
  } catch (error) {
    // This client already came through this link (unique index): counted once only.
    if (!isUniqueClash(error)) throw error;
    return { providerId: found.providerId, counted: false };
  }
}

// The provider a link points to: only a listed provider (approved, with a service), like the public
// page. A bad slug, an unknown one or a provider that is not listed are all "not found".
export async function findSharedProvider(slug: string): Promise<{ providerId: string } | null> {
  if (!isSlug(slug)) return null;
  const provider = await prisma.providerProfile.findFirst({
    where: { ...listedWhere, shareSlug: slug },
    select: { id: true },
  });
  return provider === null ? null : { providerId: provider.id };
}
