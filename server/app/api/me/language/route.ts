import { z } from 'zod';

import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { withNoStore } from '@/lib/booking/responses';
import { prisma } from '@/lib/prisma';

// The app tells the server the language of the user (fr, ar or en), so the emails of the server
// (lib/notify) are written in it. Answers 200 { language }.
const bodySchema = z.strictObject({ language: z.enum(['fr', 'ar', 'en']) });

export async function PATCH(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = bodySchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  await prisma.user.update({
    where: { id: auth.user.id },
    data: { language: parsed.data.language },
  });
  return authJson({ language: parsed.data.language }, 200);
}
