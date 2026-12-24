import Feather from '@expo/vector-icons/Feather';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { useProviderProfile } from '@/components/provider/useProviderProfile';
import { Card, ErrorState, LoadingState } from '@/components/ui';
import {
  STEP_TEXT_KEY,
  checklistItems,
  checklistSummary,
  type ChecklistItem,
  type ChecklistState,
} from '@/lib/provider-setup';
import { useTheme } from '@/lib/theme';

import { useProviderSetup } from './useProviderSetup';

const STATE_ICON: Record<ChecklistState, keyof typeof Feather.glyphMap> = {
  done: 'check-circle',
  skipped: 'minus-circle',
  missing: 'circle',
};

// "Votre profil": what is filled and what is missing, one line per step of the set-up. Tapping a line
// opens that step of the wizard on its own (route /provider-setup?step=...). It loads the set-up and the
// profile itself, so a screen only has to place it (the Profil tab, or the checklist screen).
export function ProfileChecklist() {
  const { t } = useTranslation();
  const setup = useProviderSetup();
  const profile = useProviderProfile();
  const opened = useRef(false);

  // Back from a step that was edited: the lines are loaded again, quietly.
  const { refresh } = setup;
  useFocusEffect(
    useCallback(() => {
      if (!opened.current) {
        opened.current = true;
        return;
      }
      refresh();
    }, [refresh]),
  );

  if (setup.state.status === 'error') {
    return (
      <ErrorState
        title={t('providerSetup.errorTitle')}
        message={t('providerSetup.errorMessage')}
        onRetry={setup.retry}
      />
    );
  }
  if (setup.state.status === 'loading') {
    return <LoadingState variant="skeleton" rows={3} label={t('providerSetup.loading')} />;
  }
  const bio = profile.state.status === 'ready' ? profile.state.profile.bio : '';
  return <Lines items={checklistItems(setup.state.setup, { bio })} />;
}

function Lines({ items }: Readonly<{ items: readonly ChecklistItem[] }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const summary = checklistSummary(items);
  return (
    <Card testID="profile-checklist">
      <View style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
            {t('providerSetup.checklist.title')}
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            style={[
              typography.small,
              { color: summary.requiredMissing > 0 ? colors.error : colors.textMuted },
            ]}
          >
            {summary.requiredMissing > 0
              ? t('providerSetup.checklist.requiredMissing')
              : t('providerSetup.checklist.count', {
                  filled: summary.filled,
                  total: summary.total,
                })}
          </Text>
        </View>
        <View>
          {items.map((item) => (
            <Line key={item.step} item={item} />
          ))}
        </View>
      </View>
    </Card>
  );
}

function Line({ item }: Readonly<{ item: ChecklistItem }>) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing } = useTheme();
  const title = t(`providerSetup.${STEP_TEXT_KEY[item.step]}.title`);
  const state = t(`providerSetup.checklist.${item.state}`);
  const needed = item.required && item.state !== 'done';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${state}`}
      accessibilityHint={t('providerSetup.checklist.open')}
      onPress={() => router.push({ pathname: '/provider-setup', params: { step: item.step } })}
      style={({ pressed }) => ({
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.sm,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Feather
        name={STATE_ICON[item.state]}
        size={22}
        color={item.state === 'done' ? colors.primary : needed ? colors.error : colors.textMuted}
      />
      <View style={{ flex: 1 }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{title}</Text>
        <Text style={[typography.small, { color: needed ? colors.error : colors.textMuted }]}>
          {item.required && item.state !== 'done'
            ? `${state} · ${t('providerSetup.checklist.required')}`
            : state}
        </Text>
      </View>
      <Feather
        name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'}
        size={22}
        color={colors.textMuted}
      />
    </Pressable>
  );
}
