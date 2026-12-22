import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui';
import {
  CHECKLIST_CODES,
  checklistKey,
  clampPercent,
  doneCount,
  showChecklist,
  type ProviderTips,
} from '@/lib/provider-tips';
import { useTheme } from '@/lib/theme';

// "Bienvenue sur Depanini": the steps that make a provider ready to receive requests, with a progress bar.
// It hides itself when everything is done. Only the data comes in: the screen that shows it loads it with
// useProviderTips().
export function WelcomeChecklist({
  checklist,
}: Readonly<{ checklist: ProviderTips['checklist'] }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  if (!showChecklist(checklist)) return null;

  const percent = clampPercent(checklist.percent);
  const done = doneCount(checklist.items);
  const progress = t('providerTips.progress', { done, total: checklist.items.length, percent });

  return (
    <Card testID="welcome-checklist">
      <View style={{ gap: spacing.sm }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {t('providerTips.welcomeTitle')}
        </Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {t('providerTips.welcomeLead')}
        </Text>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={progress}
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          style={{
            height: 8,
            borderRadius: radius.full,
            backgroundColor: colors.surfaceAlt,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: `${percent}%`,
              height: '100%',
              borderRadius: radius.full,
              backgroundColor: colors.accent,
            }}
          />
        </View>
        <Text style={[typography.small, { color: colors.textMuted }]}>{progress}</Text>
        <View style={{ gap: spacing.xs }}>
          {CHECKLIST_CODES.flatMap((code) => {
            const item = checklist.items.find((candidate) => candidate.code === code);
            if (!item) return [];
            const label = t(checklistKey(code));
            return [
              <View
                key={code}
                accessible
                accessibilityLabel={`${label}, ${t(item.done ? 'providerTips.done' : 'providerTips.todo')}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  minHeight: 32,
                }}
              >
                <Feather
                  name={item.done ? 'check-circle' : 'circle'}
                  size={20}
                  color={item.done ? colors.primary : colors.textMuted}
                />
                <Text
                  style={[
                    typography.body,
                    {
                      color: item.done ? colors.textMuted : colors.text,
                      textDecorationLine: item.done ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {label}
                </Text>
              </View>,
            ];
          })}
        </View>
      </View>
    </Card>
  );
}
