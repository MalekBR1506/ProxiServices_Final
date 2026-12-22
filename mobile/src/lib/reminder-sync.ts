import i18n from '@/i18n';
import { api } from '@/lib/api';
import { syncReminders } from '@/lib/local-notifications';
import { planReminders, type ReminderBooking, type ReminderTexts } from '@/lib/reminders';

// The accepted bookings of the caller, first page of 50 (latest visit first, so the coming ones are in it).
export const REMINDER_BOOKINGS_PATH = '/api/bookings?status=ACCEPTED&page=1&limit=50';

const texts: ReminderTexts = (key, values) => i18n.t(key, values);

// Asks the server for the accepted bookings and puts their reminders on the phone. An error (no network,
// logged out) leaves the reminders as they are. Never throws.
export async function refreshReminders(role: 'CLIENT' | 'PROVIDER'): Promise<void> {
  try {
    const page = await api.get<{ items: ReminderBooking[] }>(REMINDER_BOOKINGS_PATH);
    await syncReminders(planReminders({ bookings: page.items, role, now: new Date(), t: texts }));
  } catch {
    // The old reminders stay: they are still right until the next successful check.
  }
}
