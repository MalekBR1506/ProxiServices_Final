import { z } from 'zod';

import { DEFAULT_LIMIT, MAX_LIMIT } from './booking';

// Input rules of the notification routes (docs/api-contract.md, "Notifications").

// Pagination of the list: the same rules as the other list routes.
export const NOTIFICATIONS_DEFAULT_LIMIT = DEFAULT_LIMIT;
export const NOTIFICATIONS_MAX_LIMIT = MAX_LIMIT;

// A query parameter arrives as text: only a plain whole number is accepted.
const wholeNumber = z
  .string()
  .regex(/^[1-9]\d*$/, 'Must be an integer of 1 or more')
  .transform(Number);

// GET /api/notifications?page=&limit=
// `category`: one tab of the Alertes screen, or `all` (everything except the messages). Without it the
// answer holds every notification, messages included.
export const NOTIFICATION_FILTERS = ['all', 'bookings', 'reviews', 'reports', 'account'] as const;

export const listNotificationsQuerySchema = z.object({
  category: z
    .enum(NOTIFICATION_FILTERS, { error: 'Must be all, bookings, reviews, reports or account' })
    .optional(),
  page: wholeNumber.optional(),
  limit: wholeNumber
    .pipe(z.number().max(NOTIFICATIONS_MAX_LIMIT, `Must be at most ${NOTIFICATIONS_MAX_LIMIT}`))
    .optional(),
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

// The id of a notification in the URL. An empty or absurdly long id can not exist: the route answers
// 404 for it, like for any unknown id.
export const notificationIdSchema = z.string().min(1).max(64);

// PATCH /api/me/notification-settings: one or more switches, nothing else.
const onOff = z.boolean({ error: 'Must be true or false' }).optional();

export const notificationSettingsSchema = z
  .strictObject(
    { messages: onOff, bookingUpdates: onOff, reminders: onOff, tips: onOff },
    {
      error: (issue) =>
        issue.code === 'unrecognized_keys'
          ? `Unknown setting: ${issue.keys.join(', ')}`
          : undefined,
    },
  )
  .refine((settings) => Object.keys(settings).length > 0, 'Send at least one setting');

export type NotificationSettingsPatch = z.infer<typeof notificationSettingsSchema>;
