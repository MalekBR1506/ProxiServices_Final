import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Avatar, Card } from '@/components/ui';
import { isRtlText } from '@/lib/chat';
import {
  inboxTime,
  previewLine,
  rowLabel,
  serviceLine,
  type Conversation,
} from '@/lib/conversations';
import { badgeLabel } from '@/lib/notifications';
import { useTheme } from '@/lib/theme';

// One conversation of the inbox: the other person, the service, the last message and its time, and
// the number of unread messages. An unread row is bold.
export function ConversationRow({
  item,
  onPress,
}: Readonly<{ item: Conversation; onPress: () => void }>) {
  // Renders the row again when the language changes.
  useTranslation();
  const { colors, typography, spacing, radius, tabBar } = useTheme();
  const unread = item.unreadCount > 0;
  const badge = badgeLabel(item.unreadCount);
  const service = serviceLine(item);

  return (
    <Card
      size="sm"
      onPress={onPress}
      accessibilityLabel={rowLabel(item)}
      testID={`conversation-${item.bookingId}`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar name={item.name} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text
              numberOfLines={1}
              style={[
                unread ? typography.bodyStrong : typography.body,
                { color: colors.text, flex: 1 },
              ]}
            >
              {item.name}
            </Text>
            <Text
              style={[
                unread ? typography.tiny : typography.small,
                { color: unread ? colors.text : colors.textMuted },
              ]}
            >
              {inboxTime(item.lastMessage.createdAt)}
            </Text>
          </View>
          {service ? (
            <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
              {service}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text
              numberOfLines={1}
              style={[
                unread ? typography.bodyStrong : typography.small,
                {
                  flex: 1,
                  color: unread ? colors.text : colors.textMuted,
                  writingDirection: isRtlText(item.lastMessage.text) ? 'rtl' : 'ltr',
                },
              ]}
            >
              {previewLine(item)}
            </Text>
            {badge === null || badge === undefined ? null : (
              <View
                style={{
                  minWidth: tabBar.badgeSize,
                  height: tabBar.badgeSize,
                  borderRadius: radius.full,
                  paddingHorizontal: spacing.xs,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.primary,
                }}
              >
                <Text style={[typography.tiny, { color: colors.onPrimary }]}>{badge}</Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </Card>
  );
}
