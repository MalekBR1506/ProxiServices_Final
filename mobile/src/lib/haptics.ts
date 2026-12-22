import * as Haptics from 'expo-haptics';

// Light haptics only (M18): a tick when a choice changes, a soft pulse for a success and for an error.
// Nothing strong or long. A phone without a motor, or an emulator, makes the call fail: it is ignored,
// feedback is a bonus and never stops what the user is doing.
export type HapticKind = 'selection' | 'success' | 'error';

const play: Record<HapticKind, () => Promise<void>> = {
  selection: () => Haptics.selectionAsync(),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};

export function haptic(kind: HapticKind): void {
  try {
    void play[kind]().catch(() => undefined);
  } catch {
    // A native module that is missing throws at once: nothing to do.
  }
}
