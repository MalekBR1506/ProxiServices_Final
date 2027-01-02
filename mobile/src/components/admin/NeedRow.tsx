import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Badge, Card } from '@/components/ui';
import {
  countLabel,
  governoratesLabel,
  needSpoken,
  relativeAsked,
  statusLook,
  type NeedGroup,
} from '@/lib/needs';
import { useTheme } from '@/lib/theme';

// One group of unmet needs: the keyword, its status badge (icon + word), how many clients asked, two
// sample texts, the governorates and the last time. A screen reader reads it as one sentence. No client
// name: the API does not send one.
export function NeedRow({ group, now }: Readonly<{ group: NeedGroup; now: Date }>) {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const look = statusLook(group.status);

  return (
    <Card size="sm" testID={`need-${group.keyword}`}>
      <View accessible accessibilityLabel={needSpoken(group, now)} style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Text numberOfLines={2} style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>
            {group.keyword}
          </Text>
          <Badge label={look.label} variant={look.variant} icon={look.icon} />
        </View>
        <Text style={[typography.small, { color: colors.text }]}>{countLabel(group.count)}</Text>
        {group.samples.map((sample) => (
          <Text
            key={sample}
            numberOfLines={3}
            style={[typography.small, { color: colors.textMuted }]}
          >
            {t('admin.needs.quote', { text: sample })}
          </Text>
        ))}
        <Text numberOfLines={2} style={[typography.small, { color: colors.textMuted }]}>
          {governoratesLabel(group.governorates)} · {relativeAsked(group.lastAskedAt, now)}
        </Text>
      </View>
    </Card>
  );
}
