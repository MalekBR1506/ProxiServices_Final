// The categories of the Alertes screen (docs/api-contract.md, "List my notifications") and the number
// on the Alertes tab. Pure, tested in __tests__/notification-categories.test.ts.

export const CATEGORY_KEYS = ['all', 'bookings', 'reviews', 'reports', 'account'] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export type UnreadByCategory = {
  bookings: number;
  reviews: number;
  reports: number;
  account: number;
};

export const NO_UNREAD: UnreadByCategory = { bookings: 0, reviews: 0, reports: 0, account: 0 };

// The same rule as the server: the type says the category; a message belongs to none.
export function categoryOf(type: string): keyof UnreadByCategory | null {
  if (type.startsWith('MESSAGE_')) return null;
  if (type.startsWith('BOOKING_')) return 'bookings';
  if (type.startsWith('REVIEW_')) return 'reviews';
  if (type.startsWith('REPORT_')) return 'reports';
  return 'account';
}

// Warnings and suspensions: shown first, in red.
export function isUrgent(type: string): boolean {
  return type.includes('WARNING') || type.includes('SUSPEN');
}

// The unread notifications that are not messages.
export function sumUnread(counts: UnreadByCategory): number {
  return counts.bookings + counts.reviews + counts.reports + counts.account;
}

// The unread count of a chip: "Tout" adds the four others.
export function chipCount(counts: UnreadByCategory, key: CategoryKey): number {
  return key === 'all' ? sumUnread(counts) : counts[key];
}

// The number on the Alertes tab: unread messages plus unread other notifications.
export function alertsBadge(counts: UnreadByCategory, unreadMessages: number): number {
  return sumUnread(counts) + unreadMessages;
}

// The counts with one notification of `type` marked read (delta -1) or put back (+1).
export function adjustCounts(
  counts: UnreadByCategory,
  type: string,
  delta: number,
): UnreadByCategory {
  const category = categoryOf(type);
  if (!category) return counts;
  return { ...counts, [category]: Math.max(0, counts[category] + delta) };
}

// The pinned warnings first, then the page without them.
export function withPinned<T extends { id: string }>(
  pinned: readonly T[],
  items: readonly T[],
): T[] {
  const ids = new Set(pinned.map((item) => item.id));
  return [...pinned, ...items.filter((item) => !ids.has(item.id))];
}
