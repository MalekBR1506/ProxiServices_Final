import { z } from 'zod';

import { validationError } from '@/lib/api-error';
import { takenSlots } from '@/lib/booking/taken-slots';
import { providerIdSchema } from '@/lib/validation/admin';

const querySchema = z.object({ day: z.iso.date('Must be a date, like 2026-12-24') });

// Public route (no login), like the page of the provider: the slots of one day that are already
// booked. Answers 200 { day, taken }, where `taken` holds the times only. See docs/api-contract.md,
// "Taken slots".
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return validationError(query.error);

  const id = providerIdSchema.safeParse((await context.params).id);
  const taken = id.success ? await takenSlots(id.data, query.data.day) : null;
  if (taken === null) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Provider not found.' } },
      { status: 404 },
    );
  }

  return Response.json(
    { day: query.data.day, taken },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
