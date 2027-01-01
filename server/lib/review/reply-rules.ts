// The rules of the reply of a provider that need no database (docs/api-contract.md, "Reply to a review").

// The provider can change the reply for this long after the FIRST reply (`replyAt`).
export const REPLY_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

export function canEditReply(replyAt: Date, now: Date = new Date()): boolean {
  return now.getTime() - replyAt.getTime() <= REPLY_EDIT_WINDOW_MS;
}
