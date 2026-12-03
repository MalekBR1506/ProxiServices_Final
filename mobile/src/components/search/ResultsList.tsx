import Feather from '@expo/vector-icons/Feather';
import { Text, View } from 'react-native';

import { PulseBox } from '@/components/home/RailSection';
import { Button, Card } from '@/components/ui';
import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { ProviderRow } from './ProviderRow';
import type { ScreenStrings } from './screen-strings';
import type { ProviderListItem } from './types';

// The three states of the result list besides the list itself: skeleton rows while loading, an error
// card with a retry button, and "Aucun artisan trouvé" (proxiservice-screen, "Required states").
export function ResultsList({
  items,
  error,
  loading,
  locale,
  text,
  canReset,
  onRetry,
  onReset,
}: Readonly<{
  items: readonly ProviderListItem[] | null;
  error: boolean;
  loading: boolean;
  locale: AppLocale;
  text: ScreenStrings;
  canReset: boolean;
  onRetry: () => void;
  onReset: () => void;
}>) {
  const { colors, typography, spacing, radius, search } = useTheme();
  const { screen, row } = search;

  if (items && items.length > 0) {
    return (
      <View style={{ marginTop: screen.listMarginTop }}>
        {items.map((provider, index) => (
          <ProviderRow
            key={provider.id}
            provider={provider}
            locale={locale}
            divider={index < items.length - 1}
          />
        ))}
      </View>
    );
  }

  if (error) {
    return (
      <Card style={{ gap: screen.messageGap, marginTop: spacing.lg }}>
        <Text accessibilityLiveRegion="polite" style={[typography.body, { color: colors.error }]}>
          {text.error}
        </Text>
        <Button variant="primary" size="sm" label={text.retry} onPress={onRetry} />
      </Card>
    );
  }

  if (items && !loading) {
    return (
      <View
        accessibilityLiveRegion="polite"
        style={{ alignItems: 'center', gap: screen.messageGap, padding: screen.messagePadding }}
      >
        <Feather name="search" size={screen.iconSize * 2} color={colors.textMuted} />
        <Text style={[typography.heading, { color: colors.text, textAlign: 'center' }]}>
          {text.emptyTitle}
        </Text>
        <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
          {text.emptyText}
        </Text>
        {canReset ? (
          <Button variant="primary" size="sm" label={text.resetFilters} onPress={onReset} />
        ) : null}
      </View>
    );
  }

  return (
    <View
      accessible
      accessibilityLabel={text.loading}
      accessibilityState={{ busy: true }}
      style={{ marginTop: screen.listMarginTop }}
    >
      {Array.from({ length: screen.skeletonCount }, (_, index) => (
        <View
          key={index}
          style={{ flexDirection: 'row', gap: row.gap, paddingVertical: row.paddingVertical }}
        >
          <PulseBox
            width={row.photoWidth}
            height={row.photoHeight}
            borderRadius={row.photoRadius}
          />
          <View style={{ flex: 1, gap: spacing.sm, paddingTop: spacing.xs }}>
            <PulseBox
              width={160}
              height={screen.skeletonLineHeight}
              borderRadius={radius.thumbnail / 2}
            />
            <PulseBox
              width={110}
              height={screen.skeletonLineHeight}
              borderRadius={radius.thumbnail / 2}
            />
            <PulseBox
              width={200}
              height={screen.skeletonLineHeight}
              borderRadius={radius.thumbnail / 2}
            />
          </View>
        </View>
      ))}
    </View>
  );
}
