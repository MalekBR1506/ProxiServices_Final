import { SETTINGS_PATH, type SettingsAnswer } from '@/components/notifications/settings';
import i18n from '@/i18n';
import { api } from '@/lib/api';
import { cancelAllReminders, syncReminders } from '@/lib/local-notifications';
import { planReminders, type ReminderBooking, type ReminderTexts } from '@/lib/reminders';
import { loadStoredSession } from '@/lib/session';

// The accepted bookings of the caller, first page of 50, the latest visit first. Limit: the list is not
// paged here, so with more than 50 accepted bookings the ones beyond the first 50 get no reminder, and
// since the latest visits come first those are the NEAREST ones. Nobody has that many accepted jobs at
// once today; if it ever happens, read the next pages (or ask the server for the coming ones only).
export const REMINDER_BOOKINGS_PATH = '/api/bookings?status=ACCEPTED&page=1&limit=50';

const texts: ReminderTexts = (key, values) => i18n.t(key, values);

// Asks the server for the "reminders" switch of the notification settings (#117): when it is off, every
// reminder is taken off the phone and nothing is planned. Otherwise it asks for the accepted bookings and
// puts their reminders on the phone. An error (no network, logged out) leaves the reminders as they are.
// Never throws.
export async function refreshReminders(role: 'CLIENT' | 'PROVIDER'): Promise<void> {
  try {
    const { settings } = await api.get<SettingsAnswer>(SETTINGS_PATH);
    if (settings.reminders === false) {
      await cancelAllReminders();
      return;
    }
    const page = await api.get<{ items: ReminderBooking[] }>(REMINDER_BOOKINGS_PATH);
    await syncReminders(planReminders({ bookings: page.items, role, now: new Date(), t: texts }));
  } catch {
    // The old reminders stay: they are still right until the next successful check.
  }
}

// The same, for a caller that has no role at hand (the notification settings): the role is read from the
// stored session. Nothing happens for an admin or when nobody is logged in. Never throws.
export async function refreshRemindersOfSession(): Promise<void> {
  try {
    const role = (await loadStoredSession())?.user?.role;
    if (role === 'CLIENT' || role === 'PROVIDER') await refreshReminders(role);
  } catch {
    // Nothing to do: the next app opening rebuilds the reminders.
  }
}
