import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { Pressable, Share, Text } from 'react-native';

import { shareProvider } from '@/components/provider/share';
import { useToast } from '@/components/ui';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Partager": opens the share sheet of the phone (React Native's own Share, no package) with a short
// text. Closing the sheet is normal; only a sheet that could not open shows a message.
export function ShareButton({
  label,
  message,
  title,
  testID,
}: Readonly<{ label: string; message: string; title: string; testID?: string }>) {
  const { t } = useTranslation();
  const toast = useToast();
  const { colors, typography, spacing, radius } = useTheme();

  const share = async () => {
    const result = await shareProvider((content) => Share.share(content), { message, title });
    if (result === 'failed') toast.show(t('portfolio.share.failed'), 'error');
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={share}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: radius.full,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Feather name="share-2" size={22} color={colors.text} />
      <Text style={[typography.bodyStrong, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}
