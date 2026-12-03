import { prisma } from '../prisma';
import { listedProvider } from './listed';

// The service categories with the number of providers listed for each (same rule as the search),
// ordered by French name. Only public fields leave the server.
export async function listCategories() {
  const categories = await prisma.category.findMany({
    select: {
      id: true,
      slug: true,
      nameFr: true,
      nameAr: true,
      nameEn: true,
      icon: true,
      _count: { select: { providers: { where: listedProvider } } },
    },
    orderBy: { nameFr: 'asc' },
  });

  return categories.map(({ _count, ...category }) => ({
    ...category,
    providerCount: _count.providers,
  }));
}
