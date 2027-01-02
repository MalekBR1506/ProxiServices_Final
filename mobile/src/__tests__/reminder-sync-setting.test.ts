import { api } from '@/lib/api';
import { cancelAllReminders, syncReminders } from '@/lib/local-notifications';
import {
  REMINDER_BOOKINGS_PATH,
  refreshReminders,
  refreshRemindersOfSession,
} from '@/lib/reminder-sync';
import { loadStoredSession } from '@/lib/session';

// The "reminders" switch of the notification settings (#117) against the reminders of the phone (M26).

jest.mock('@/i18n', () => ({ __esModule: true, default: { t: (key: string) => key } }));
jest.mock('@/lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('@/lib/local-notifications', () => ({
  syncReminders: jest.fn(),
  cancelAllReminders: jest.fn(),
}));

jest.mock('@/lib/session', () => ({ loadStoredSession: jest.fn() }));

const get = jest.mocked(api.get);
const stored = jest.mocked(loadStoredSession);
const sync = jest.mocked(syncReminders);
const cancelAll = jest.mocked(cancelAllReminders);

const settings = (reminders: boolean) => ({
  settings: { messages: true, bookingUpdates: true, reminders, tips: true },
});

function answers(reminders: boolean | 'error') {
  get.mockImplementation((path: string) => {
    if (path === '/api/me/notification-settings') {
      return reminders === 'error'
        ? Promise.reject(new Error('offline'))
        : Promise.resolve(settings(reminders));
    }
    if (path === REMINDER_BOOKINGS_PATH) return Promise.resolve({ items: [] });
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

beforeEach(() => {
  get.mockReset();
  sync.mockReset().mockResolvedValue(undefined);
  cancelAll.mockReset().mockResolvedValue(undefined);
});

describe('refreshReminders and the "reminders" setting', () => {
  it('cancels every reminder and plans nothing when the setting is off', async () => {
    answers(false);

    await refreshReminders('CLIENT');

    expect(cancelAll).toHaveBeenCalledTimes(1);
    expect(sync).not.toHaveBeenCalled();
    // The bookings are not even asked for.
    expect(get).not.toHaveBeenCalledWith(REMINDER_BOOKINGS_PATH);
  });

  it('plans the reminders as before when the setting is on', async () => {
    answers(true);

    await refreshReminders('PROVIDER');

    expect(cancelAll).not.toHaveBeenCalled();
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it('leaves the reminders alone when the setting can not be read', async () => {
    answers('error');

    await expect(refreshReminders('CLIENT')).resolves.toBeUndefined();

    expect(cancelAll).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
  });
});

describe('refreshRemindersOfSession', () => {
  const session = (role: string | null) =>
    stored.mockResolvedValue(
      role === null
        ? null
        : ({ token: 't', user: { role } } as unknown as Awaited<
            ReturnType<typeof loadStoredSession>
          >),
    );

  it('uses the role of the stored session', async () => {
    session('PROVIDER');
    answers(false);

    await refreshRemindersOfSession();

    expect(cancelAll).toHaveBeenCalledTimes(1);
  });

  it('does nothing for an admin or when nobody is logged in', async () => {
    answers(false);
    session('ADMIN');
    await refreshRemindersOfSession();
    session(null);
    await refreshRemindersOfSession();

    expect(get).not.toHaveBeenCalled();
    expect(cancelAll).not.toHaveBeenCalled();
  });
});
