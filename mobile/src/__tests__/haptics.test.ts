import * as Haptics from 'expo-haptics';

import { haptic } from '@/lib/haptics';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const selection = jest.mocked(Haptics.selectionAsync);
const notification = jest.mocked(Haptics.notificationAsync);

beforeEach(() => {
  selection.mockReset().mockResolvedValue(undefined);
  notification.mockReset().mockResolvedValue(undefined);
});

describe('haptic', () => {
  it('plays a light selection tick', () => {
    haptic('selection');

    expect(selection).toHaveBeenCalledTimes(1);
    expect(notification).not.toHaveBeenCalled();
  });

  it('plays the success and the error notifications, and nothing stronger', () => {
    haptic('success');
    haptic('error');

    expect(notification).toHaveBeenNthCalledWith(1, 'success');
    expect(notification).toHaveBeenNthCalledWith(2, 'error');
  });

  it('ignores a phone that can not vibrate (the promise fails)', async () => {
    selection.mockRejectedValue(new Error('no motor'));

    expect(() => haptic('selection')).not.toThrow();
    await Promise.resolve();
  });

  it('ignores a native module that throws at once', () => {
    notification.mockImplementation(() => {
      throw new Error('module missing');
    });

    expect(() => haptic('success')).not.toThrow();
  });
});
