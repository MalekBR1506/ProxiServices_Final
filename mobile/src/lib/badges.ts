import type Feather from '@expo/vector-icons/Feather';

// The badges the server computes (docs/api-contract.md, "Badges"; server/lib/badges/). The API sends
// only an `id` (and the `year` of MEMBER_SINCE); the texts are in the i18n files under `badges.*`.
// Without React, so it is tested in __tests__/badges.test.ts.

type FeatherName = keyof typeof Feather.glyphMap;

// The name of the app in the "Nouveau sur …" badge. It is passed to the text as {{brand}}, so renaming
// the app is this one line, in the three languages.
export const BRAND_NAME = 'Depanini';

export const PROVIDER_BADGE_IDS = [
  'VERIFIED',
  'TOP_RATED',
  'FAST_REPLY',
  'RELIABLE',
  'JOBS_100',
  'JOBS_50',
  'NEW',
] as const;
export type ProviderBadgeId = (typeof PROVIDER_BADGE_IDS)[number];

export const CLIENT_BADGE_IDS = [
  'RELIABLE_CLIENT',
  'HELPFUL_REVIEWS',
  'LOYAL',
  'MEMBER_SINCE',
] as const;
export type ClientBadgeId = (typeof CLIENT_BADGE_IDS)[number];

export type BadgeId = ProviderBadgeId | ClientBadgeId;
export type ProviderBadge = Readonly<{ id: ProviderBadgeId }>;
export type ClientBadge = Readonly<{ id: ClientBadgeId; year?: number }>;
export type AnyBadge = Readonly<{ id: BadgeId; year?: number }>;

// One Feather icon per badge: the icon and the word always go together, never colour alone.
export const BADGE_ICONS: Record<BadgeId, FeatherName> = {
  VERIFIED: 'shield',
  TOP_RATED: 'star',
  FAST_REPLY: 'zap',
  RELIABLE: 'thumbs-up',
  JOBS_100: 'award',
  JOBS_50: 'award',
  NEW: 'sunrise',
  RELIABLE_CLIENT: 'user-check',
  HELPFUL_REVIEWS: 'message-square',
  LOYAL: 'repeat',
  MEMBER_SINCE: 'calendar',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// The badges of an answer, keeping only the ones this version of the app knows: a badge added later
// on the server is left out instead of showing a raw id. Anything that is not a list gives [] (an older
// server sends no `badges`).
export function readBadges<T extends BadgeId>(
  value: unknown,
  known: readonly T[],
): { id: T; year?: number }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item) || !known.includes(item.id as T)) return [];
    const id = item.id as T;
    return typeof item.year === 'number' ? [{ id, year: item.year }] : [{ id }];
  });
}

export const readProviderBadges = (value: unknown): ProviderBadge[] =>
  readBadges(value, PROVIDER_BADGE_IDS);
export const readClientBadges = (value: unknown): ClientBadge[] =>
  readBadges(value, CLIENT_BADGE_IDS);

// The i18n key of the text of a badge and its parameters: t(key, params).
export function badgeText(badge: AnyBadge): {
  key: string;
  params: Record<string, string | number>;
} {
  if (badge.id === 'NEW') return { key: 'badges.names.NEW', params: { brand: BRAND_NAME } };
  if (badge.id === 'MEMBER_SINCE') {
    return { key: 'badges.names.MEMBER_SINCE', params: { year: badge.year ?? '' } };
  }
  return { key: `badges.names.${badge.id}`, params: {} };
}

// The badges a card shows: at most `max`, in the server's order, without the ones in `hide` (for
// example VERIFIED on a card of the search, where every provider is verified, or a badge the screen
// already shows another way).
export function cardBadges<T extends AnyBadge>(
  badges: readonly T[],
  max: number,
  hide: readonly BadgeId[] = [],
): T[] {
  return badges.filter((badge) => !hide.includes(badge.id)).slice(0, max);
}
