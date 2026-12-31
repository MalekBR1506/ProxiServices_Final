import type { Role } from '@/app/generated/prisma/client';
import { validationError, validationErrorResponse } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound, withNoStore } from '@/lib/booking/responses';
import { createMessage, type CreateMessageResult } from '@/lib/chat/create';
import { listMessages } from '@/lib/chat/list';
import { sendVoiceMessage } from '@/lib/chat/send-voice';
import { checkVoice, parseDuration, requestOrigin, VOICE_MAX_BYTES } from '@/lib/chat/voice';
import { bookingIdSchema } from '@/lib/validation/booking';
import { createMessageSchema, listMessagesQuerySchema } from '@/lib/validation/message';

// The chat of a booking, for its two parties only: the client who created it and the provider it was
// sent to. Anybody else gets 404 NOT_FOUND, the same answer as for a booking that does not exist.
// See docs/api-contract.md, "Booking messages".

type Context = { params: Promise<{ id: string }> };

// Answers 200 { items, canSend }, oldest first; ?after=<message id> for the newer ones only.
export async function GET(request: Request, context: Context) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const query = listMessagesQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) return withNoStore(validationError(query.error));

  const result = await listMessages(auth.user, id.data, query.data.after);
  switch (result.kind) {
    case 'not-found':
      return bookingNotFound();
    case 'unknown-after':
      return withNoStore(validationErrorResponse({ after: 'Must be a message of this booking' }));
    case 'found':
      return authJson({ items: result.items, canSend: result.canSend }, 200);
  }
}

// The multipart envelope (boundaries, headers of the parts) adds a little to the size of the sound.
const ENVELOPE_BYTES = 16 * 1024;

function chatClosed(): Response {
  return authJson(
    {
      error: {
        code: 'CHAT_CLOSED',
        message: 'Messages can only be sent while the booking is accepted or in progress.',
      },
    },
    409,
  );
}

function answerOf(result: CreateMessageResult): Response {
  switch (result.kind) {
    case 'not-found':
      return bookingNotFound();
    case 'closed':
      return chatClosed();
    case 'created':
      return authJson({ message: result.message }, 201);
  }
}

function voiceTooLarge(): Response {
  return withNoStore(
    authJson(
      { error: { code: 'FILE_TOO_LARGE', message: 'The voice message must be 2 MB at most.' } },
      413,
    ),
  );
}

function unsupportedVoice(): Response {
  return withNoStore(
    authJson(
      {
        error: {
          code: 'UNSUPPORTED_FILE_TYPE',
          message: 'The voice message must be an M4A sound.',
        },
      },
      415,
    ),
  );
}

// A voice message: multipart/form-data with the file "audio" (M4A, 2 MB at most) and "durationMs"
// (1000 to 60000). The type is read from the content of the file, not from its name.
async function postVoice(request: Request, user: { id: string; role: Role }, bookingId: string) {
  // Refuse a body that is clearly too big before reading it.
  const length = Number(request.headers.get('content-length'));
  if (Number.isFinite(length) && length > VOICE_MAX_BYTES + ENVELOPE_BYTES) return voiceTooLarge();

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return withNoStore(validationErrorResponse({ audio: 'Send a multipart/form-data body' }));
  }

  const audio = form.get('audio');
  const durationMs = parseDuration(form.get('durationMs'));
  const fields: Record<string, string> = {};
  if (!(audio instanceof Blob) || audio.size === 0) fields.audio = 'Required';
  if (durationMs === null) fields.durationMs = 'Must be a whole number from 1000 to 60000';
  if (Object.keys(fields).length > 0 || !(audio instanceof Blob) || durationMs === null) {
    return withNoStore(validationErrorResponse(fields));
  }
  if (audio.size > VOICE_MAX_BYTES) return voiceTooLarge();

  const bytes = new Uint8Array(await audio.arrayBuffer());
  const check = checkVoice(bytes);
  if (!check.ok) return check.problem === 'too-large' ? voiceTooLarge() : unsupportedVoice();

  return answerOf(
    await sendVoiceMessage(
      user,
      bookingId,
      { bytes, contentType: check.contentType, durationMs },
      requestOrigin(request),
    ),
  );
}

// Send a message: { text }, or a voice message (multipart, see postVoice). Only while the booking is
// ACCEPTED or IN_PROGRESS (409 CHAT_CLOSED otherwise). Answers 201 { message }.
export async function POST(request: Request, context: Context) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  if ((request.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
    return postVoice(request, auth.user, id.data);
  }

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = createMessageSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  return answerOf(await createMessage(auth.user, id.data, { text: parsed.data.text }));
}
