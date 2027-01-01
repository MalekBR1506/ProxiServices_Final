import { prisma } from '@/lib/prisma';

// The needs for the admin (GET /api/admin/needs): grouped by keyword, with the count, the OPEN
// groups first (the most asked first), then the COVERED ones. A group is OPEN when at least one of its
// needs is OPEN. Never the client: the admin sees what is missing, not who asked.
export type NeedGroup = {
  keyword: string;
  // Up to 2 texts of the clients, as written, the most recent first (different texts when possible).
  samples: string[];
  count: number;
  openCount: number;
  status: 'OPEN' | 'COVERED';
  governorates: { name: string; count: number }[];
  lastAskedAt: Date;
};

type Row = {
  text: string;
  keyword: string;
  governorate: string | null;
  status: 'OPEN' | 'COVERED';
  createdAt: Date;
};

// Two texts, the newest first, never the same text twice (so the admin sees two ways of saying it).
function sampleTexts(rows: readonly Row[]): string[] {
  const newest = [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const samples: string[] = [];
  for (const row of newest) {
    // The text of a deleted account is empty: it counts, but it is not shown.
    if (row.text !== '' && !samples.includes(row.text)) samples.push(row.text);
    if (samples.length === 2) break;
  }
  return samples;
}

export function groupNeeds(rows: readonly Row[]): NeedGroup[] {
  const groups = new Map<string, { rows: Row[]; places: Map<string, number> }>();
  for (const row of rows) {
    // The needs of a deleted account have no keyword any more: they are not a group to show.
    if (row.keyword === '') continue;
    const group = groups.get(row.keyword) ?? {
      rows: [],
      places: new Map<string, number>(),
    };
    group.rows.push(row);
    if (row.governorate)
      group.places.set(row.governorate, (group.places.get(row.governorate) ?? 0) + 1);
    groups.set(row.keyword, group);
  }

  const result = [...groups].map(([word, group]): NeedGroup => {
    const openCount = group.rows.filter((row) => row.status === 'OPEN').length;
    const samples = sampleTexts(group.rows);
    return {
      keyword: word,
      samples,
      count: group.rows.length,
      openCount,
      status: openCount > 0 ? 'OPEN' : 'COVERED',
      governorates: [...group.places]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      lastAskedAt: new Date(Math.max(...group.rows.map((row) => row.createdAt.getTime()))),
    };
  });

  const rank = (group: NeedGroup) => (group.status === 'OPEN' ? 0 : 1);
  return result.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      b.openCount - a.openCount ||
      b.count - a.count ||
      a.keyword.localeCompare(b.keyword),
  );
}

export async function listNeedGroups(): Promise<NeedGroup[]> {
  const rows = await prisma.unmetNeed.findMany({
    select: { text: true, keyword: true, governorate: true, status: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  return groupNeeds(rows);
}
