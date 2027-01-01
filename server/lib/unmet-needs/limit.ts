// 10 needs per hour and per client: enough for a real person, too few to fill the table. Kept out of the
// route file: a Next.js route file may only export the HTTP methods and its config.
export const NEEDS_LIMIT = { limit: 10, windowMs: 60 * 60 * 1000 } as const;
