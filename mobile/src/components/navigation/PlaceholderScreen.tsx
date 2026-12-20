import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme';

import { useTabBarClearance } from './FloatingTabBar';
import { useTabBarScroll } from './tab-bar-scroll';

const FILLER_ROWS = 10;

// Temporary screen for a tab or a route that is not built yet: its title on the sand background.
// The filler rows only make the page long enough to test the tab bar hiding on scroll.
// Each placeholder is replaced by the real screen in its own task.
export function PlaceholderScreen({
  title,
  withTabBar = true,
  children,
}: Readonly<{ title: string; withTabBar?: boolean; children?: ReactNode }>) {
  const { colors, typography, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const clearance = useTabBarClearance();
  const scrollProps = useTabBarScroll();

  return (
    <ScrollView
      {...scrollProps}
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.xl,
        paddingBottom: withTabBar ? clearance : insets.bottom + spacing.xl,
        paddingHorizontal: spacing.page,
        gap: spacing.md,
      }}
    >
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {title}
      </Text>
      <Text style={[typography.body, { color: colors.textMuted }]}>{t('placeholder.todo')}</Text>
      {children}
      {Array.from({ length: FILLER_ROWS }, (_, index) => (
        <View
          key={index}
          style={{
            height: spacing.xxxl * 2,
            borderRadius: radius.categoryCard,
            backgroundColor: colors.surface,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.line,
          }}
        />
      ))}
    </ScrollView>
  );
}
