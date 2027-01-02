import { prisma } from '@/lib/prisma';
import { listedWhere } from '@/lib/search/listed';

import { isSlug, makeSlug } from './slug';

// The share link of a provider (R34, docs/api-contract.md "Share link").

const TRIES = 5;

function isUniqueClash(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

export type MyShare = { slug: string };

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
