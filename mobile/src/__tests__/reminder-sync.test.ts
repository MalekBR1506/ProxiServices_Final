import * as Notifications from 'expo-notifications';

import { cancelAllReminders, syncReminders } from '@/lib/local-notifications';
import type { PlannedReminder } from '@/lib/reminders';

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

const mocked = {
  permissions: jest.mocked(Notifications.getPermissionsAsync),
  scheduled: jest.mocked(Notifications.getAllScheduledNotificationsAsync),
  cancel: jest.mocked(Notifications.cancelScheduledNotificationAsync),
  schedule: jest.mocked(Notifications.scheduleNotificationAsync),
};

const reminder = (identifier: string): PlannedReminder => ({
  identifier,
  kind: 'hour',
  at: new Date(2030, 0, 1, 9),
  title: 'Titre',
  body: 'Texte',
  bookingId: 'b1',
});
const onPhone = (...identifiers: string[]) =>
  identifiers.map((identifier) => ({ identifier })) as Notifications.NotificationRequest[];

beforeEach(() => {
  mocked.permissions.mockReset().mockResolvedValue({ granted: true } as never);
  mocked.scheduled.mockReset().mockResolvedValue([]);
  mocked.cancel.mockReset().mockResolvedValue(undefined);
  mocked.schedule.mockReset().mockResolvedValue('id');
});

describe('syncReminders', () => {
  it('schedules a reminder at its date, with its identifier', async () => {
    await syncReminders([reminder('reminder|b1|hour|1')]);

    expect(mocked.schedule).toHaveBeenCalledTimes(1);
    expect(mocked.schedule.mock.calls[0][0]).toMatchObject({
      identifier: 'reminder|b1|hour|1',
      content: { title: 'Titre', body: 'Texte', data: { bookingId: 'b1' } },
      trigger: { type: 'date', date: new Date(2030, 0, 1, 9) },
    });
  });

  it('does not schedule again a reminder the phone already has', async () => {
    mocked.scheduled.mockResolvedValue(onPhone('reminder|b1|hour|1'));

    await syncReminders([reminder('reminder|b1|hour|1')]);

    expect(mocked.schedule).not.toHaveBeenCalled();
    expect(mocked.cancel).not.toHaveBeenCalled();
  });

  it('cancels the reminder of a booking that is gone, and only reminders', async () => {
    mocked.scheduled.mockResolvedValue(onPhone('reminder|old|hour|1', 'other'));

    await syncReminders([]);

    expect(mocked.cancel).toHaveBeenCalledTimes(1);
    expect(mocked.cancel).toHaveBeenCalledWith('reminder|old|hour|1');
  });

  it('does nothing without the permission', async () => {
    mocked.permissions.mockResolvedValue({ granted: false } as never);

    await syncReminders([reminder('reminder|b1|hour|1')]);

    expect(mocked.schedule).not.toHaveBeenCalled();
  });

  it('never throws, even when the phone refuses', async () => {
    mocked.schedule.mockRejectedValue(new Error('no'));

    await expect(syncReminders([reminder('reminder|b1|hour|1')])).resolves.toBeUndefined();
  });
});

describe('cancelAllReminders', () => {
  it('removes every reminder and keeps the other notifications', async () => {
    mocked.scheduled.mockResolvedValue(onPhone('reminder|a|hour|1', 'reminder|b|evening|2', 'x'));

    await cancelAllReminders();

    expect(mocked.cancel.mock.calls.map(([identifier]) => identifier)).toEqual([
      'reminder|a|hour|1',
      'reminder|b|evening|2',
    ]);
  });
});
