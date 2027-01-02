import { useTranslation } from 'react-i18next';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import type { ProviderStrings } from './strings';

// The bottom bar of the provider page (the design's `.dockbar`): "À partir de" and the lowest price on
// the start side, the "Réserver" button filling the rest. It stays above the content and keeps clear of
// the home indicator. `onHeight` tells the screen how much room to leave under its content.
export function BookBar({
  price,
  providerName,
  strings,
  onBook,
  onHeight,
  paused = false,
}: Readonly<{
  price: { label: string; value: string } | null;
  providerName: string;
  strings: ProviderStrings;
  onBook: () => void;
  onHeight: (height: number) => void;
  // "En pause": "Indisponible pour le moment" instead of the price, and the button is off.
  paused?: boolean;
}>) {
  const { colors, typography, spacing, statRow } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  return (
    <View
      onLayout={(event: LayoutChangeEvent) => onHeight(event.nativeEvent.layout.height)}
      style={{
        position: 'absolute',
        start: 0,
        end: 0,
        bottom: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.lg,
        paddingHorizontal: spacing.page,
        paddingTop: spacing.md,
        paddingBottom: Math.max(insets.bottom, spacing.lg),
        backgroundColor: colors.background,
        borderTopWidth: statRow.dividerWidth,
        borderTopColor: colors.line,
      }}
    >
      {paused ? (
        <Text
          accessibilityRole="alert"
          style={[typography.bodyStrong, { flexShrink: 1, color: colors.textMuted }]}
        >
          {t('pause.unavailable')}
        </Text>
      ) : null}
      {price !== null && !paused ? (
        <View accessible accessibilityLabel={`${price.label} ${price.value}`}>
          <Text style={[typography.small, { color: colors.textMuted }]}>{price.label}</Text>
          <Text style={[typography.number, { fontSize: 22, color: colors.accentText }]}>
            {price.value}
          </Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Button
          label={strings.book}
          testID="book-button"
          variant="primary"
          accessibilityLabel={strings.bookLabel(providerName)}
          disabled={paused}
          onPress={onBook}
        />
      </View>
    </View>
  );
}
