import Feather from '@expo/vector-icons/Feather';
import type { TOptions } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { relativeDate } from '@/lib/admin-log';
import {
  describeNotification,
  isUnread,
  notificationTexts,
  rowAccessibilityLabel,
  type AppNotification,
  type Translate,
} from '@/lib/notifications';
import { useTheme } from '@/lib/theme';

// One notification: an icon, the title, the text and when. An unread one is in bold, with a dot
// (the dot has a shape, so the state is not shown by the weight alone) and a tinted icon tile. A screen
// reader reads the whole row as one sentence that starts with "Non lue" when it is unread.
export function NotificationRow({
  item,
  now,
  onPress,
}: Readonly<{ item: AppNotification; now: Date; onPress: () => void }>) {
  const { colors, typography, spacing, radius } = useTheme();
  const { t } = useTranslation();
  // The `t` of the hook, so the text follows a change of language.
  const translate: Translate = (key, values) => t(key, values as TOptions);
  const look = describeNotification(item, translate);
  const { body } = notificationTexts(item, translate);
  const unread = isUnread(item);
  const when = relativeDate(item.createdAt, now);

  return (
    <Card
      size="sm"
      onPress={onPress}
      accessibilityLabel={rowAccessibilityLabel(item, when, translate)}
      testID={`notification-${item.id}`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View
          style={{
            width: spacing.xxxl,
            height: spacing.xxxl,
            borderRadius: radius.icon,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: unread ? colors.accentSoft : colors.surfaceAlt,
          }}
        >
          <Feather name={look.icon} size={22} color={unread ? colors.onAccentSoft : colors.text} />
        </View>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text
            numberOfLines={1}
            style={[unread ? typography.bodyStrong : typography.body, { color: colors.text }]}
          >
            {look.title}
          </Text>
          <Text
            numberOfLines={2}
            style={[
              typography.small,
              unread
                ? { color: colors.text, fontFamily: typography.bodyStrong.fontFamily }
                : { color: colors.textMuted },
            ]}
          >
            {body}
          </Text>
          <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
            {when}
          </Text>
        </View>
        {unread ? (
          <View
            style={{
              width: spacing.md,
              height: spacing.md,
              borderRadius: radius.full,
              backgroundColor: colors.accentText,
            }}
          />
        ) : null}
      </View>
    </Card>
  );
}
