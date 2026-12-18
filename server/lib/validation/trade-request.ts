import { z } from 'zod';

import { text } from './auth';

// The body of POST /api/provider/trade-requests: the trade the provider wants, as they typed it.
export const TRADE_TEXT_MIN = 3;
export const TRADE_TEXT_MAX = 60;

export const tradeRequestSchema = z.object({
  text: text()
    .trim()
    .min(TRADE_TEXT_MIN, `Must be at least ${TRADE_TEXT_MIN} characters`)
    .max(TRADE_TEXT_MAX, `Must be at most ${TRADE_TEXT_MAX} characters`),
});

export type TradeRequestInput = z.infer<typeof tradeRequestSchema>;
