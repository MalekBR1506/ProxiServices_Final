// Rules of the social portfolio (M24, docs/api-contract.md, "Portfolio posts"). Pure: no database.

export const POST_TEXT_MAX = 500;
export const POST_PHOTOS_MIN = 1;
export const POST_PHOTOS_MAX = 6;
// About 2 MB a photo, like the profile photo and the job photos (the app sends a 1280 px JPEG).
export const POST_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const POST_PHOTO_FOLDER = 'portfolio';

export const COMMENT_TEXT_MAX = 300;

// Comments are rate limited per user, so the comment box can not be used to flood a post.
export const COMMENT_LIMIT_PER_MINUTE = 5;
export const COMMENT_LIMIT_PER_HOUR = 30;

const MASK = '***';

// An email, and a Tunisian phone number (8 digits, with spaces, dots or dashes, with or without
// +216 / 00216). The patterns are those of lib/monitoring/scrub-event.ts; a number next to a letter or
// a digit is left alone.
const CONTACT_PATTERNS: readonly RegExp[] = [
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
  /(?<![0-9A-Za-z])(?:(?:\+|00)?216[\s.-]?)?\d(?:[\s.-]?\d){7}(?![0-9A-Za-z])/g,
];

// A comment is public: the phone numbers and emails in it are replaced by "***", so nobody is
// contacted outside the app through it.
export function maskContacts(text: string): string {
  return CONTACT_PATTERNS.reduce((out, pattern) => out.replace(pattern, MASK), text);
}

// Whether the author is over the rate limit, from the number of comments written in the last minute
// and in the last hour (deleted ones count: removing a comment does not give a new turn).
export function isCommentRateLimited(lastMinute: number, lastHour: number): boolean {
  return lastMinute >= COMMENT_LIMIT_PER_MINUTE || lastHour >= COMMENT_LIMIT_PER_HOUR;
}
