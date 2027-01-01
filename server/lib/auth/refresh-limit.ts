import { createRateLimiter } from '../rate-limit';

// `POST /api/auth/refresh` (docs/api-contract.md, "Renew the token").

// 20 calls per hour and per account. The app calls the route once each time it starts, so this is far
// more than a person needs, and it stops a stolen or buggy client from making the server read the
// database in a loop. Per account and not per IP: many phones share one address on a mobile network.
// In memory, per server instance (see lib/rate-limit.ts).
export const refreshLimiter = createRateLimiter({ limit: 20, windowMs: 60 * 60 * 1000 });
