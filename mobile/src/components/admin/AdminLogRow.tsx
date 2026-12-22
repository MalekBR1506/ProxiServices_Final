import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Badge, Card } from '@/components/ui';
import { describeAction, relativeDate, targetLabel, type AdminLogItem } from '@/lib/admin-log';
import { useTheme } from '@/lib/theme';

// One action of the history: an icon, what the admin acted on, the status badge (icon + word), who did
// it and when. A screen reader reads the whole row as one sentence.
export function AdminLogRow({ item, now }: Readonly<{ item: AdminLogItem; now: Date }>) {
  const { colors, typography, spacing, radius } = useTheme();
  const { t } = useTranslation();
  const look = describeAction(item.action);
  const target = targetLabel(item);
  const when = relativeDate(item.createdAt, now);
  const author = t('admin.history.by', { name: item.admin.name });

  return (
    <Card size="sm" testID={`admin-log-${item.id}`}>
      <View
        accessible
        accessibilityLabel={`${look.label}, ${target}, ${author}, ${when}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
      >
        <View
          style={{
            width: spacing.xxxl,
            height: spacing.xxxl,
            borderRadius: radius.icon,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surfaceAlt,
          }}
        >
          <Feather name={look.icon} size={22} color={colors.text} />
        </View>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text numberOfLines={1} style={[typography.bodyStrong, { color: colors.text }]}>
            {target}
          </Text>
          <Badge label={look.label} variant={look.variant} />
          <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
            {author} · {when}
          </Text>
        </View>
      </View>
    </Card>
  );
}
