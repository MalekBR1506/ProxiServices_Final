import type Feather from '@expo/vector-icons/Feather';

// The reasons the search API sends with `sort=best` (server/lib/search/ranking.ts, `REASONS`;
// docs/api-contract.md, "Smart ranking"). Anything else is ignored, so a new reason on the server
// never shows a blank chip in an older app. The words are in the i18n dictionaries (`search.ranking.*`).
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

// The i18n key of the word of each reason.
export const reasonKeys = {
  near: 'search.ranking.near',
  top_rated: 'search.ranking.topRated',
  available_today: 'search.ranking.availableToday',
} as const satisfies Record<RankingReason, string>;

export type ReasonChip = Readonly<{
  reason: RankingReason;
  labelKey: (typeof reasonKeys)[RankingReason];
  icon: keyof typeof Feather.glyphMap;
}>;

// The chips to show for the `reasons` of one provider: known reasons only, no duplicate, at most
// MAX_REASONS, always in the same order. An absent or empty list gives no chip.
export function reasonChips(reasons: readonly string[] | null | undefined): ReasonChip[] {
  if (!reasons || reasons.length === 0) return [];
  return PRIORITY.filter((reason) => reasons.includes(reason))
    .slice(0, MAX_REASONS)
    .map((reason) => ({ reason, labelKey: reasonKeys[reason], icon: reasonIcons[reason] }));
}
