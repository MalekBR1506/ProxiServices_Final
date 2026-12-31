import { prisma } from '@/lib/prisma';
import { DEFAULT_LIMIT, type MyReportsQuery } from '@/lib/validation/report';

import { reportSelect, type ReportObject } from './serialize';

// The reports of the caller (docs/api-contract.md, "List my reports").

export type MyReportsPage = {
  items: ReportObject[];
  page: number;
  limit: number;
  total: number;
};

// Newest first (the id breaks ties, so a page never repeats or skips a report). The filter is the id
// of the logged-in user: the reports of somebody else are never read.
export async function listMyReports(
  reporterId: string,
  query: MyReportsQuery,
): Promise<MyReportsPage> {
  const page = query.page ?? 1;
  const limit = query.limit ?? DEFAULT_LIMIT;
  const where = { reporterId };

  const [items, total] = await prisma.$transaction([
    prisma.report.findMany({
      where,
      select: reportSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.report.count({ where }),
  ]);

  return { items, page, limit, total };
}
