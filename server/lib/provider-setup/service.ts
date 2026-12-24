import { Prisma } from '@/app/generated/prisma/client';
import type { SetupUpdateInput } from '@/lib/validation/provider-setup';
import { prisma } from '@/lib/prisma';

import { buildSetupView, withExistingData, type SetupView } from './rules';

const select = {
  currentStep: true,
  tradesStatus: true,
  zoneStatus: true,
  availabilityStatus: true,
  photoBioStatus: true,
  servicesPricesStatus: true,
} as const;

// What the profile already has (see withExistingData in rules.ts).
const existingSelect = {
  delegation: true,
  _count: { select: { categories: true, weeklyAvailability: true } },
} as const;

// GET: the progress of the logged-in provider. null when the account has no provider profile.
// Reading never creates the row: no row means the wizard was never started. A provider who already has
// a trade, a zone and a weekly interval is set up, whatever the row says.
export async function getSetup(userId: string): Promise<SetupView | null> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true, setup: { select }, ...existingSelect },
  });
  if (!profile) return null;
  return buildSetupView(withExistingData(profile.setup, existingOf(profile)));
}

function existingOf(profile: {
  delegation: string;
  _count: { categories: number; weeklyAvailability: number };
}) {
  return {
    categoryCount: profile._count.categories,
    delegation: profile.delegation,
    availabilityCount: profile._count.weeklyAvailability,
  };
}

// PATCH: only the sent fields change; the row is created by the first PATCH.
export async function updateSetup(
  userId: string,
  input: SetupUpdateInput,
): Promise<SetupView | null> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true, ...existingSelect },
  });
  if (!profile) return null;

  const s = input.steps ?? {};
  const data = {
    ...(s.trades && { tradesStatus: s.trades }),
    ...(s.zone && { zoneStatus: s.zone }),
    ...(s.availability && { availabilityStatus: s.availability }),
    ...(s.photoBio && { photoBioStatus: s.photoBio }),
    ...(s.servicesPrices && { servicesPricesStatus: s.servicesPrices }),
    ...(input.currentStep && { currentStep: input.currentStep }),
  };
  const write = () =>
    prisma.providerSetup.upsert({
      where: { providerId: profile.id },
      create: { providerId: profile.id, ...data },
      update: data,
      select,
    });
  let row;
  try {
    row = await write();
  } catch (error) {
    // Two first PATCH at the same moment: both see no row and both try to create it. The second one
    // hits the unique key of providerId: the row exists now, so the same write becomes an update.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
      throw error;
    }
    row = await write();
  }
  return buildSetupView(withExistingData(row, existingOf(profile)));
}
