// The times of a code sent by email. The app only knows them for a code it asked for itself.

export const CODE_VALID_SECONDS = 15 * 60;
// After this long without the email, the screen suggests where to look.
export const CODE_SLOW_SECONDS = 60;

let sent: { email: string; at: number } | null = null;

export function markCodeSent(email: string, at = Date.now()): void {
  sent = { email: email.trim().toLowerCase(), at };
}

export function codeSentAt(email: string): number | null {
  return sent?.email === email.trim().toLowerCase() ? sent.at : null;
}

export function codeTime(sentAt: number, now: number) {
  const left = Math.max(0, Math.ceil((sentAt + CODE_VALID_SECONDS * 1000 - now) / 1000));
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return {
    clock,
    expired: left === 0,
    urgent: left <= 60,
    slow: now - sentAt >= CODE_SLOW_SECONDS * 1000,
  };
}
