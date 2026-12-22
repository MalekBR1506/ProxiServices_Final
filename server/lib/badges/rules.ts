import type { BookingStatus, ProviderStatus } from '@/app/generated/prisma/client';

// The badges of a provider and of a client (docs/api-contract.md, "Badges"). They are computed from
// the data each time they are read, never stored and never set by hand: a badge goes away by itself
// when its rule is no longer true. Only the "Vérifié" badge follows a decision of an admin, through the
// existing APPROVED status of the provider.
//
// Everything here is pure (no database): the facts come from batch.ts, `now` is passed in, so every
// rule and every boundary is tested without a database.

// The rules that look back in time ("in 90 days") count what happened after this instant.
export const WINDOW_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

// Below this number of answered requests a provider has no acceptance rate and no answer time: a
// percentage of 1 or 2 requests says nothing, and a new provider must never show "0 %".
export const MIN_ANSWERED = 5;
// "Nouveau": fewer requests than this, ever.
export const NEW_PROVIDER_REQUESTS = 5;
// "Répond vite": the median answer time is under this.
export const FAST_REPLY_MINUTES = 30;
// "Fiable": at least this share of the answered requests were accepted.
export const RELIABLE_PERCENT = 95;
// "Top noté": at least this rating, with at least this number of reviews.
export const TOP_RATED_AVG = 4.8;
export const TOP_RATED_REVIEWS = 10;
// "50 travaux" and "100 travaux": finished jobs.
export const JOBS_STEPS = [100, 50] as const;
// "Client fiable": a cancellation less than this before the time of the booking is "last minute".
export const LAST_MINUTE_HOURS = 24;
// "Avis utiles": reviews written.
export const HELPFUL_REVIEWS = 10;
// "Fidèle": finished bookings with the same provider.
export const LOYAL_BOOKINGS = 5;

export const PROVIDER_BADGES = [
  'VERIFIED',
  'TOP_RATED',
  'FAST_REPLY',
  'RELIABLE',
  'JOBS_100',
  'JOBS_50',
  'NEW',
] as const;
export type ProviderBadgeId = (typeof PROVIDER_BADGES)[number];

export const CLIENT_BADGES = [
  'RELIABLE_CLIENT',
  'HELPFUL_REVIEWS',
  'LOYAL',
  'MEMBER_SINCE',
] as const;
export type ClientBadgeId = (typeof CLIENT_BADGES)[number];

export type ProviderBadge = { id: ProviderBadgeId };
// MEMBER_SINCE carries the year of sign-up ("Membre depuis 2026").
export type ClientBadge =
  { id: Exclude<ClientBadgeId, 'MEMBER_SINCE'> } | { id: 'MEMBER_SINCE'; year: number };

// Is this instant inside the last WINDOW_DAYS days? The boundary instant itself is inside.
export function inWindow(date: Date, now: Date): boolean {
  const since = now.getTime() - WINDOW_DAYS * DAY_MS;
  return date.getTime() >= since && date.getTime() <= now.getTime();
}

// The first instant of the window, for the database queries (batch.ts filters with it, then the rules
// check again with inWindow).
export function windowStart(now: Date): Date {
  return new Date(now.getTime() - WINDOW_DAYS * DAY_MS);
}

// ---------------------------------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------------------------------

// One request sent to the provider, as the database has it.
export type RequestRow = {
  createdAt: Date;
  status: BookingStatus;
  acceptedAt: Date | null;
  updatedAt: Date;
};

// When the provider answered the request, or null when they did not (still pending, or cancelled by
// the client before an answer). An accepted request has acceptedAt (it stays set when the job goes on,
// and when the client cancels after the acceptance). A declined request has no timestamp of its own:
// DECLINED is final, nothing writes the row after it, so its updatedAt is the moment of the answer.
export function answeredAt(row: RequestRow): Date | null {
  if (row.acceptedAt !== null) return row.acceptedAt;
  if (row.status === 'DECLINED') return row.updatedAt;
  return null;
}

// The requests of the last 90 days (by the day the client sent them) that the provider answered.
function answeredInWindow(rows: readonly RequestRow[], now: Date) {
  return rows.flatMap((row) => {
    const at = answeredAt(row);
    return at !== null && inWindow(row.createdAt, now)
      ? [
          {
            accepted: row.acceptedAt !== null,
            minutes: (at.getTime() - row.createdAt.getTime()) / 60000,
          },
        ]
      : [];
  });
}

// How many requests of the last 90 days the provider answered (the "Mes badges" screen shows it next
// to a missing percentage: "3 of 5 answered requests").
export function answeredCount(rows: readonly RequestRow[], now: Date): number {
  return answeredInWindow(rows, now).length;
}

// The share of the answered requests of the last 90 days that were accepted, as a whole percent
// rounded down (94.9 % is 94, so it never shows 95 when the badge says no). null below MIN_ANSWERED
// answered requests: no percentage, never "0 %".
export function acceptanceRate(rows: readonly RequestRow[], now: Date): number | null {
  const answered = answeredInWindow(rows, now);
  if (answered.length < MIN_ANSWERED) return null;
  const accepted = answered.filter((request) => request.accepted).length;
  return Math.floor((accepted * 100) / answered.length);
}

// The median time between the request and the answer, in whole minutes rounded down, over the answered
// requests of the last 90 days. null below MIN_ANSWERED answered requests.
export function medianAnswerMinutes(rows: readonly RequestRow[], now: Date): number | null {
  const minutes = answeredInWindow(rows, now)
    .map((request) => request.minutes)
    .sort((a, b) => a - b);
  if (minutes.length < MIN_ANSWERED) return null;
  const middle = Math.floor(minutes.length / 2);
  const median =
    minutes.length % 2 === 1 ? minutes[middle] : (minutes[middle - 1] + minutes[middle]) / 2;
  return Math.floor(median);
}

// "Répond vite": the median answer time of the last 90 days is under 30 minutes (29 min 59 s counts).
// (Whole minutes rounded down: a median of 29.9 minutes is 29, under 30; 30.0 is not.)
export function isFastReply(rows: readonly RequestRow[], now: Date): boolean {
  const median = medianAnswerMinutes(rows, now);
  return median !== null && median < FAST_REPLY_MINUTES;
}

// "Fiable": at least 95 % of the answered requests of the last 90 days were accepted, and none was
// cancelled by the provider. A provider can not cancel a booking (docs/bookings.md, rule 5: only the
// client cancels), so the second half is always true and every cancellation is the client's: none
// counts against the provider, whatever the reason. Compared in whole numbers, so 19 of 20 (95 %) has
// it and 94 of 100 does not, without any rounding.
export function isReliable(rows: readonly RequestRow[], now: Date): boolean {
  const answered = answeredInWindow(rows, now);
  if (answered.length < MIN_ANSWERED) return false;
  const accepted = answered.filter((request) => request.accepted).length;
  return accepted * 100 >= answered.length * RELIABLE_PERCENT;
}

// "Top noté": a rating of at least 4.8 with at least 10 reviews. ratingAvg is stored rounded to two
// decimals (lib/review/stats.ts), so it is compared in hundredths.
export function isTopRated(ratingAvg: number, ratingCount: number): boolean {
  return ratingCount >= TOP_RATED_REVIEWS && Math.round(ratingAvg * 100) >= TOP_RATED_AVG * 100;
}

// "100 travaux", else "50 travaux", else nothing: only the highest step is shown.
export function jobsBadge(completedJobs: number): 'JOBS_100' | 'JOBS_50' | null {
  if (completedJobs >= JOBS_STEPS[0]) return 'JOBS_100';
  if (completedJobs >= JOBS_STEPS[1]) return 'JOBS_50';
  return null;
}

// "Vérifié": an admin approved the provider (the existing APPROVED status).
export function isVerified(status: ProviderStatus): boolean {
  return status === 'APPROVED';
}

// "Nouveau sur <app>": fewer than 5 requests ever, whatever their status.
export function isNewProvider(totalRequests: number): boolean {
  return totalRequests < NEW_PROVIDER_REQUESTS;
}

export type ProviderFacts = {
  status: ProviderStatus;
  ratingAvg: number;
  ratingCount: number;
  // Every request ever sent to the provider, and how many of them are COMPLETED.
  totalRequests: number;
  completedJobs: number;
  // The requests sent in the last 90 days (batch.ts reads only those).
  recentRequests: readonly RequestRow[];
};

// The badges of one provider, in the order of PROVIDER_BADGES.
export function providerBadges(facts: ProviderFacts, now: Date): ProviderBadge[] {
  const earned = new Set<ProviderBadgeId>();
  if (isVerified(facts.status)) earned.add('VERIFIED');
  if (isTopRated(facts.ratingAvg, facts.ratingCount)) earned.add('TOP_RATED');
  if (isFastReply(facts.recentRequests, now)) earned.add('FAST_REPLY');
  if (isReliable(facts.recentRequests, now)) earned.add('RELIABLE');
  const jobs = jobsBadge(facts.completedJobs);
  if (jobs !== null) earned.add(jobs);
  if (isNewProvider(facts.totalRequests)) earned.add('NEW');
  return PROVIDER_BADGES.filter((id) => earned.has(id)).map((id) => ({ id }));
}

// ---------------------------------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------------------------------

// A booking the client cancelled. A cancellation has no timestamp of its own: CANCELLED is final,
// nothing writes the row after it, so its updatedAt is the moment of the cancellation.
export type CancellationRow = { scheduledAt: Date; cancelledAt: Date };

// Cancelled less than 24 hours before the time of the booking (or after it).
export function isLastMinute(row: CancellationRow): boolean {
  return row.scheduledAt.getTime() - row.cancelledAt.getTime() < LAST_MINUTE_HOURS * 60 * 60 * 1000;
}

// "Client fiable": at least one finished booking, and in the last 90 days no last-minute cancellation
// and no "no-show" report from a provider (batch.ts leaves out the reports an admin rejected). Without
// a finished booking there is nothing to be reliable about yet.
export function isReliableClient(
  facts: Pick<ClientFacts, 'completedBookings' | 'cancellations' | 'noShowReports'>,
  now: Date,
): boolean {
  if (facts.completedBookings < 1) return false;
  const lateCancel = facts.cancellations.some(
    (row) => inWindow(row.cancelledAt, now) && isLastMinute(row),
  );
  const noShow = facts.noShowReports.some((reportedAt) => inWindow(reportedAt, now));
  return !lateCancel && !noShow;
}

// "Avis utiles": 10 reviews written.
export function hasHelpfulReviews(reviewsWritten: number): boolean {
  return reviewsWritten >= HELPFUL_REVIEWS;
}

// "Fidèle": 5 finished bookings with the same provider.
export function isLoyal(mostWithOneProvider: number): boolean {
  return mostWithOneProvider >= LOYAL_BOOKINGS;
}

const yearFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Tunis', year: 'numeric' });

// The year of sign-up, in Tunis: an account made on 31 December at 23:30 in Tunis is of that year.
export function signUpYear(createdAt: Date): number {
  return Number(yearFormat.format(createdAt));
}

export type ClientFacts = {
  createdAt: Date;
  reviewsWritten: number;
  completedBookings: number;
  // The most COMPLETED bookings with one single provider.
  mostWithOneProvider: number;
  // Cancelled bookings of the last 90 days (batch.ts reads only those).
  cancellations: readonly CancellationRow[];
  // When each "no-show" report about the client was made (last 90 days).
  noShowReports: readonly Date[];
};

// The badges of one client, in the order of CLIENT_BADGES. "Membre depuis" is always there.
export function clientBadges(facts: ClientFacts, now: Date): ClientBadge[] {
  const badges: ClientBadge[] = [];
  if (isReliableClient(facts, now)) badges.push({ id: 'RELIABLE_CLIENT' });
  if (hasHelpfulReviews(facts.reviewsWritten)) badges.push({ id: 'HELPFUL_REVIEWS' });
  if (isLoyal(facts.mostWithOneProvider)) badges.push({ id: 'LOYAL' });
  badges.push({ id: 'MEMBER_SINCE', year: signUpYear(facts.createdAt) });
  return badges;
}
