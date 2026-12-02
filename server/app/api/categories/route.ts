import { prisma } from '@/lib/prisma';

// Public route: list the service categories, ordered by French name.
// It reads the database, so Next.js runs it at request time; the browser/CDN cache is set below.
export async function GET() {
  const items = await prisma.category.findMany({
    select: { id: true, slug: true, nameFr: true, nameAr: true, nameEn: true, icon: true },
    orderBy: { nameFr: 'asc' },
  });

  return Response.json({ items }, { headers: { 'Cache-Control': 'public, s-maxage=3600' } });
}
