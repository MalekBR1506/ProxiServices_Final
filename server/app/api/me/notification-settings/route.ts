import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { withNoStore } from '@/lib/booking/responses';
import { getNotificationSettings, updateNotificationSettings } from '@/lib/notification/settings';
import { notificationSettingsSchema } from '@/lib/validation/notification';

// The notification switches of the logged-in user, never of somebody else. Answers 200 { settings }.
// See docs/api-contract.md, "Notification settings".

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  return authJson({ settings: await getNotificationSettings(auth.user.id) }, 200);
}

export async function PATCH(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = notificationSettingsSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  return authJson({ settings: await updateNotificationSettings(auth.user.id, parsed.data) }, 200);
}
