import { listCategories } from '@/lib/search/categories';

// Public route: list the service categories, ordered by French name, each with `providerCount`, the
// number of providers listed for it (the ones GET /api/providers finds for that category).
// It reads the database, so Next.js runs it at request time; the browser/CDN cache is set below.
export async function GET() {
  const items = await listCategories();

  return Response.json({ items }, { headers: { 'Cache-Control': 'public, s-maxage=3600' } });
}
