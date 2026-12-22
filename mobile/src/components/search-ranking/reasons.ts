import type Feather from '@expo/vector-icons/Feather';

import type { AppLocale } from '@/lib/locale';

// The reasons the search API sends with `sort=best` (server/lib/search/ranking.ts, `REASONS`;
// docs/api-contract.md, "Smart ranking"). Anything else is ignored, so a new reason on the server
// never shows a blank chip in an older app.
export type RankingReason = 'near' | 'top_rated' | 'available_today';

// At most this many chips on a card: it must stay one short line.
export const MAX_REASONS = 2;

// The order in which the chips are kept when there are more than MAX_REASONS.
const PRIORITY: readonly RankingReason[] = ['near', 'top_rated', 'available_today'];

export const reasonIcons: Record<RankingReason, keyof typeof Feather.glyphMap> = {
  near: 'map-pin',
  top_rated: 'star',
  available_today: 'clock',
};

// Short words, one or two. The Arabic texts should be read by a native speaker before release.
export const reasonLabels: Record<AppLocale, Record<RankingReason, string>> = {
  fr: { near: 'Proche', top_rated: 'Très bien noté', available_today: "Dispo aujourd'hui" },
  en: { near: 'Nearby', top_rated: 'Top rated', available_today: 'Available today' },
  ar: { near: 'قريب', top_rated: 'تقييم ممتاز', available_today: 'متاح اليوم' },
};

export type ReasonChip = Readonly<{
  reason: RankingReason;
  label: string;
  icon: keyof typeof Feather.glyphMap;
}>;

// The chips to show for the `reasons` of one provider: known reasons only, no duplicate, at most
// MAX_REASONS, always in the same order. An absent or empty list gives no chip.
export function reasonChips(
  reasons: readonly string[] | null | undefined,
  locale: AppLocale,
): ReasonChip[] {
  if (!reasons || reasons.length === 0) return [];
  return PRIORITY.filter((reason) => reasons.includes(reason))
    .slice(0, MAX_REASONS)
    .map((reason) => ({
      reason,
      label: reasonLabels[locale][reason],
      icon: reasonIcons[reason],
    }));
}
