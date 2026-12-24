import type { Prisma } from '@/app/generated/prisma/client';
import { findCategory, normalizeText } from '@/lib/chatbot/categories';
import { normalizeNeed } from '@/lib/unmet-needs/normalize';

// When an admin creates a trade (an accepted trade request), the open needs that ask for it are COVERED.
// A need matches the trade when its keyword (or its normalized text)
//  - is the name of the trade (French, Arabic or English) or its slug, or contains one of them as whole
//    words ("je cherche un jardinier" is not the name "jardinage", but "carrelage salle de bain" holds
//    "carrelage"), or
//  - is found by the keywords of the chatbot as this trade (findCategory), which know the derja words.
export type CoveredTrade = { slug: string; nameFr: string; nameAr: string; nameEn: string };

export function needMatchesTrade(normalizedNeed: string, trade: CoveredTrade): boolean {
  if (normalizedNeed === '') return false;
  const padded = ` ${normalizedNeed} `;
  const names = [trade.nameFr, trade.nameAr, trade.nameEn, trade.slug.replace(/-/g, ' ')]
    .map(normalizeText)
    .filter((name) => name !== '');
  if (names.some((name) => padded.includes(` ${name} `))) return true;
  return findCategory(normalizedNeed) === trade.slug;
}

// Marks the OPEN needs that the new trade covers. Runs inside the transaction of the decision, with its
// client, so the trade and the needs change together. Returns how many needs were covered.
export async function coverNeeds(
  tx: Pick<Prisma.TransactionClient, 'unmetNeed'>,
  trade: CoveredTrade,
): Promise<number> {
  const open = await tx.unmetNeed.findMany({
    where: { status: 'OPEN' },
    select: { id: true, keyword: true, text: true },
  });
  const ids = open
    .filter(
      (need) =>
        needMatchesTrade(need.keyword, trade) || needMatchesTrade(normalizeNeed(need.text), trade),
    )
    .map((need) => need.id);
  if (ids.length === 0) return 0;
  const { count } = await tx.unmetNeed.updateMany({
    where: { id: { in: ids }, status: 'OPEN' },
    data: { status: 'COVERED' },
  });
  return count;
}
