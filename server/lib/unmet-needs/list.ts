import { prisma } from '@/lib/prisma';

// The needs for the admin (GET /api/admin/needs): grouped by normalized word, with the count, the OPEN
// groups first (the most asked first), then the COVERED ones. A group is OPEN when at least one of its
// needs is OPEN. Never the client: the admin sees what is missing, not who asked.
export type NeedGroup = {
  word: string;
  // The most common way the clients wrote it (the first one on a tie), as written.
  example: string;
  count: number;
  openCount: number;
  status: 'OPEN' | 'COVERED';
  governorates: { name: string; count: number }[];
  lastAskedAt: Date;
};

type Row = {
  text: string;
  normalizedWord: string;
  governorate: string | null;
  status: 'OPEN' | 'COVERED';
  createdAt: Date;
};

export function groupNeeds(rows: readonly Row[]): NeedGroup[] {
  const groups = new Map<
    string,
    { rows: Row[]; texts: Map<string, number>; places: Map<string, number> }
  >();
  for (const row of rows) {
    const group = groups.get(row.normalizedWord) ?? {
      rows: [],
      texts: new Map<string, number>(),
      places: new Map<string, number>(),
    };
    group.rows.push(row);
    group.texts.set(row.text, (group.texts.get(row.text) ?? 0) + 1);
    if (row.governorate)
      group.places.set(row.governorate, (group.places.get(row.governorate) ?? 0) + 1);
    groups.set(row.normalizedWord, group);
  }

  const result = [...groups].map(([word, group]): NeedGroup => {
    const openCount = group.rows.filter((row) => row.status === 'OPEN').length;
    const example = [...group.texts].sort((a, b) => b[1] - a[1])[0][0];
    return {
      word,
      example,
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
      a.word.localeCompare(b.word),
  );
}

export async function listNeedGroups(): Promise<NeedGroup[]> {
  const rows = await prisma.unmetNeed.findMany({
    select: { text: true, normalizedWord: true, governorate: true, status: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  return groupNeeds(rows);
}
