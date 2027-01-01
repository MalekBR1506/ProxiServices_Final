import type { Prisma } from '@/app/generated/prisma/client';

// The review object of docs/api-contract.md ("The review object"), shared by the review routes.

// The only fields that are read from the database. The email and the phone of the client are not in
// the list, so they can not leave by mistake.
export const reviewSelect = {
  id: true,
  bookingId: true,
  rating: true,
  comment: true,
  createdAt: true,
  reply: true,
  replyAt: true,
  client: { select: { name: true } },
} satisfies Prisma.ReviewSelect;

export type ReviewRow = Prisma.ReviewGetPayload<{ select: typeof reviewSelect }>;

export type ReviewObject = {
  id: string;
  bookingId: string;
  rating: number;
  comment: string;
  authorName: string;
  // The photos of a review are not stored yet (no table): always an empty list for now.
  photos: { id: string }[];
  createdAt: string;
  // The public reply of the provider and when it was first written, null until there is one.
  reply: string | null;
  replyAt: string | null;
};

// "Leila K.": the first name and the first letter of the last name. A name of one word stays as it is.
export function authorName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'Client';
  if (words.length === 1) return words[0];
  const initial = Array.from(words[words.length - 1])[0]?.toUpperCase() ?? '';
  return `${words[0]} ${initial}.`;
}

export function serializeReview(row: ReviewRow): ReviewObject {
  return {
    id: row.id,
    bookingId: row.bookingId,
    rating: row.rating,
    comment: row.comment,
    authorName: authorName(row.client.name),
    photos: [],
    createdAt: row.createdAt.toISOString(),
    reply: row.reply,
    replyAt: row.replyAt?.toISOString() ?? null,
  };
}
