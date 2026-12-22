import { validationError, validationErrorResponse } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { needKeyword } from '@/lib/unmet-needs/normalize';
import { createNeedSchema } from '@/lib/validation/needs';

// 10 needs per hour and per client: enough for a real person, too few to fill the table.
export const NEEDS_LIMIT = { limit: 10, windowMs: 60 * 60 * 1000 } as const;

// POST /api/needs (client only): "I looked for X and found nothing". Answers 201 { need }. The text is kept
// as the client wrote it; the keyword groups the same need for the admin. See docs/api-contract.md,
// "Unmet needs".
export async function POST(request: Request) {
  const auth = await requireRole(request, 'CLIENT');
  if (auth instanceof Response) return auth;

  const limited = rateLimit(`needs:${auth.user.id}`, NEEDS_LIMIT);
  if (!limited.allowed) {
    const response = authJson(
      { error: { code: 'RATE_LIMITED', message: 'Too many requests, try again later.' } },
      429,
    );
    response.headers.set('Retry-After', String(limited.retryAfter));
    return response;
  }

  const read = await readJsonObject(request);
  if (!read.ok) return read.response;
  const parsed = createNeedSchema.safeParse(read.body);
  if (!parsed.success) return validationError(parsed.error);

  const keyword = needKeyword(parsed.data.text, parsed.data.keyword);
  if (keyword === '') {
    return validationErrorResponse({ text: 'Must contain letters' });
  }

  const need = await prisma.unmetNeed.create({
    data: {
      clientId: auth.user.id,
      text: parsed.data.text,
      keyword,
      governorate: parsed.data.governorate ?? null,
    },
    select: {
      id: true,
      text: true,
      keyword: true,
      governorate: true,
      status: true,
      createdAt: true,
    },
  });
  return authJson({ need }, 201);
}
