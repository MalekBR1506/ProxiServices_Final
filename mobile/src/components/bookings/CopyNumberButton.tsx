import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import { useToast } from '@/components/ui';
import { bookingNumberToCopy } from '@/lib/booking-number';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Copier": puts the booking number in the clipboard, to quote it to the support. Used next to the
// number on the booking detail and in the header of the chat.
export function CopyNumberButton({ number }: Readonly<{ number: string }>) {
  const { t } = useTranslation();
  const toast = useToast();
  const { colors, typography, spacing } = useTheme();

  const copy = () => {
    Clipboard.setStringAsync(bookingNumberToCopy(number))
      .then(() => toast.show(t('bookingNumber.copied'), 'success'))
      // The clipboard can refuse (no permission): say so instead of an unhandled rejection.
      .catch(() => toast.show(t('bookingNumber.copyFailed'), 'error'));
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('bookingNumber.copy')}
      accessibilityHint={t('bookingNumber.copyHint')}
      onPress={copy}
      style={{
        minHeight: minTouchTarget,
        minWidth: minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs,
      }}
      testID="copy-booking-number"
    >
      <Feather name="copy" size={18} color={colors.accentText} />
      <Text style={[typography.small, { color: colors.accentText }]}>
        {t('bookingNumber.copy')}
      </Text>
    </Pressable>
  );
}
