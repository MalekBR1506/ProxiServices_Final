import { prisma } from '@/lib/prisma';

import { listedWhere } from './listed';
import { providerSelect, toItem } from './query';

// The public page of one provider: the same object as an item of the search (name, bio, delegation,
// position, rating, categories, services). Only the fields of `providerSelect` are read, so no email,
// phone or password hash can leave. Returns null when the provider is not listed (see listed.ts) or
// does not exist.
export async function getListedProvider(id: string) {
  const row = await prisma.providerProfile.findFirst({
    where: { id, ...listedWhere },
    select: providerSelect,
  });
  return row ? toItem(row) : null;
}
