import type { Prisma } from '@/app/generated/prisma/client';

// The categories of the Alertes screen (docs/api-contract.md, "List my notifications"). The messages
// are not among them: they have their own inbox.

export const CATEGORIES = ['bookings', 'reviews', 'reports', 'account'] as const;
export type Category = (typeof CATEGORIES)[number];

// What the type says: BOOKING_ACCEPTED is a booking, REPORT_STATUS_CHANGED a report. Whatever is
// not one of these three and not a message (a warning, a suspension, a type added later) is "account".
const PREFIXES = { bookings: 'BOOKING_', reviews: 'REVIEW_', reports: 'REPORT_' } as const;
const MESSAGE_PREFIX = 'MESSAGE_';

export function categoryOf(type: string): Category | null {
  if (type.startsWith(MESSAGE_PREFIX)) return null;
  for (const category of ['bookings', 'reviews', 'reports'] as const) {
    if (type.startsWith(PREFIXES[category])) return category;
  }
  return 'account';
}

// The filter of a list: one category, or every one that is not a message.
export function categoryWhere(category: Category | 'all'): Prisma.NotificationWhereInput {
  if (category === 'bookings' || category === 'reviews' || category === 'reports') {
    return { type: { startsWith: PREFIXES[category] } };
  }
  const others = [
    ...Object.values(PREFIXES).map((prefix) => ({ type: { startsWith: prefix } })),
    { type: { startsWith: MESSAGE_PREFIX } },
  ];
  // "account": none of the others. "all": only the messages are left out.
  return category === 'account'
    ? { NOT: others }
    : { NOT: { type: { startsWith: MESSAGE_PREFIX } } };
}

// Warnings and suspensions: shown first, in red.
export const pinnedWhere: Prisma.NotificationWhereInput = {
  OR: [{ type: { contains: 'WARNING' } }, { type: { contains: 'SUSPEN' } }],
};

export type UnreadByCategory = Record<Category, number>;

// The unread notifications per category, from the count per type.
export function unreadByCategory(
  rows: readonly { type: string; _count: { _all: number } }[],
): UnreadByCategory {
  const counts: UnreadByCategory = { bookings: 0, reviews: 0, reports: 0, account: 0 };
  for (const row of rows) {
    const category = categoryOf(row.type);
    if (category) counts[category] += row._count._all;
  }
  return counts;
}
