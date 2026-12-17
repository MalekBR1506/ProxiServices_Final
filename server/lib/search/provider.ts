import { prisma } from '@/lib/prisma';

import { listedWhere } from './listed';
import { providerSelect, toItem } from './query';

// The public page of one provider. Same object as an item of the search (name, bio, delegation,
// position, rating, categories, services), plus the `description` of each service: the search list
// does not need it, the page of one provider shows it. Only the fields of `providerSelect` and the
// service description are read, so no email, phone or password hash can leave. Returns null when the
// provider is not listed (see listed.ts) or does not exist.
export async function getListedProvider(id: string) {
  const row = await prisma.providerProfile.findFirst({
    where: { id, ...listedWhere },
    select: {
      ...providerSelect,
      services: {
        select: { ...providerSelect.services.select, description: true },
        orderBy: providerSelect.services.orderBy,
      },
    },
  });
  if (row === null) return null;

  // toItem keeps the order of the services, so the descriptions line up with them.
  const item = toItem(row);
  return {
    ...item,
    services: item.services.map((service, index) => ({
      ...service,
      description: row.services[index].description,
    })),
  };
}
