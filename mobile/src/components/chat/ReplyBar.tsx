import Feather from '@expo/vector-icons/Feather';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { minTouchTarget, useTheme } from '@/lib/theme';

// Above the input: the message being answered, with a button to give up.
export function ReplyBar({
  name,
  text,
  onCancel,
}: Readonly<{ name: string; text: string; onCancel: () => void }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.page,
        paddingTop: spacing.sm,
      }}
    >
      <View
        style={{
          flex: 1,
          borderStartWidth: 3,
          borderStartColor: colors.primary,
          paddingStart: spacing.sm,
        }}
      >
        <Text numberOfLines={1} style={[typography.tiny, { color: colors.text }]}>
          {t('chat.replyingTo', { name })}
        </Text>
        <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
          {text}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('chat.cancelReply')}
        onPress={onCancel}
        style={{
          width: minTouchTarget,
          height: minTouchTarget,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Feather name="x" size={22} color={colors.text} />
      </Pressable>
    </View>
  );
}
