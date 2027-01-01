// 30 flags per hour for each user: a real person flags a few answers, a script does not. Kept out of the
// route file: a Next.js route file may only export the HTTP methods and its config.
export const CHAT_FLAG_LIMIT = { limit: 30, windowMs: 60 * 60 * 1000 } as const;
