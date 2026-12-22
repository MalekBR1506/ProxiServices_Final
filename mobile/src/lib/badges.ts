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

// ---------- "Mes badges" (GET /api/account/badges) ----------

export type ProviderProgress = Readonly<{
  // Requests answered in the last 90 days. The rate and the median are null below 5 of them.
  answeredRequests: number;
  acceptanceRate: number | null;
  medianAnswerMinutes: number | null;
  ratingAvg: number;
  ratingCount: number;
  completedJobs: number;
  totalRequests: number;
}>;

export type ClientProgress = Readonly<{
  reviewsWritten: number;
  completedBookings: number;
  mostWithOneProvider: number;
}>;

export type MyBadges =
  | Readonly<{ role: 'PROVIDER'; badges: readonly ProviderBadge[]; progress: ProviderProgress }>
  | Readonly<{ role: 'CLIENT'; badges: readonly ClientBadge[]; progress: ClientProgress }>;

export const MY_BADGES_PATH = '/api/account/badges';

// The minimums the server uses (server/lib/badges/rules.ts), shown in the progress texts.
export const MIN_ANSWERED = 5;
const STEPS = { JOBS_50: 50, JOBS_100: 100, HELPFUL_REVIEWS: 10, LOYAL: 5, TOP_RATED_REVIEWS: 10 };

// Never in the "to earn" list: "Nouveau sur …" is only for the first requests (it can only be lost),
// and "Membre depuis" is always there.
const NEVER_TO_EARN: readonly BadgeId[] = ['NEW', 'MEMBER_SINCE'];

// The earned badges (in the server's order) and the ones still to earn (in the order of the list).
// "100 travaux" includes "50 travaux": the server sends only the highest one, so 50 is not "to earn".
export function badgeSections(data: MyBadges): { earned: AnyBadge[]; toEarn: AnyBadge[] } {
  const earned: AnyBadge[] =
    data.role === 'PROVIDER' ? readProviderBadges(data.badges) : readClientBadges(data.badges);
  const all: readonly BadgeId[] = data.role === 'PROVIDER' ? PROVIDER_BADGE_IDS : CLIENT_BADGE_IDS;
  const have = new Set<BadgeId>(earned.map((badge) => badge.id));
  if (have.has('JOBS_100')) have.add('JOBS_50');
  const toEarn = all
    .filter((id) => !have.has(id) && !NEVER_TO_EARN.includes(id))
    .map((id) => ({ id }));
  return { earned, toEarn };
}

export type I18nText = { key: string; params: Record<string, string | number> };

// How to earn a badge: one text per badge (badges.howTo.*).
export function howToEarn(id: BadgeId): I18nText {
  return id === 'NEW'
    ? { key: 'badges.howTo.NEW', params: { brand: BRAND_NAME } }
    : { key: `badges.howTo.${id}`, params: {} };
}

// Where the user stands for a badge still to earn ("4 / 10"), or null for a badge without a count
// (Vérifié, Client fiable) or one that is about the rate and the time (see providerStats).
export function progressText(
  id: BadgeId,
  data: MyBadges,
  format: (value: number) => string,
): I18nText | null {
  const step = (done: number, goal: number): I18nText => ({
    key: 'badges.progress.count',
    params: { done: format(Math.min(done, goal)), goal: format(goal) },
  });
  if (data.role === 'PROVIDER') {
    const { progress } = data;
    if (id === 'JOBS_50' || id === 'JOBS_100') return step(progress.completedJobs, STEPS[id]);
    if (id === 'TOP_RATED') {
      return {
        key: 'badges.progress.rating',
        params: {
          rating: format(progress.ratingAvg),
          reviews: format(progress.ratingCount),
          goal: format(STEPS.TOP_RATED_REVIEWS),
        },
      };
    }
    return null;
  }
  const { progress } = data;
  if (id === 'HELPFUL_REVIEWS') return step(progress.reviewsWritten, STEPS.HELPFUL_REVIEWS);
  if (id === 'LOYAL') return step(progress.mostWithOneProvider, STEPS.LOYAL);
  return null;
}

// The acceptance rate and the median answer time of a provider, over 90 days. Below 5 answered
// requests there is no number at all, never "0 %": a line says how many answers are still needed.
export function providerStats(
  progress: ProviderProgress,
  format: (value: number) => string,
): I18nText[] {
  if (progress.acceptanceRate === null || progress.medianAnswerMinutes === null) {
    return [
      {
        key: 'badges.stats.notYet',
        params: { done: format(progress.answeredRequests), goal: format(MIN_ANSWERED) },
      },
    ];
  }
  return [
    { key: 'badges.stats.rate', params: { rate: format(progress.acceptanceRate) } },
    { key: 'badges.stats.median', params: { minutes: format(progress.medianAnswerMinutes) } },
  ];
}
