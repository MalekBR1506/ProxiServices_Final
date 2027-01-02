import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { StatTile } from '@/components/ui';
import { formatPercent, periodTiles, type PeriodStats, type PeriodTile } from '@/lib/admin-stats';
import { currentLanguage, formatNumber } from '@/lib/format';
import { minTouchTarget, useTheme } from '@/lib/theme';

const NO_VALUE = '–';
const TILE_STYLE = { flexGrow: 1, flexBasis: '45%', minWidth: 140 } as const;

// The tiles of the chosen period on the Résumé tab, two per row, with the UI kit StatTile like the tiles
// of #121. The providers to validate and the open reports use the dark "to handle" tile when there is at
// least one. A tile with a list (validations, reports) is a button that opens that tab with its filter;
// the others (new clients, bookings, rates) have no list in the app and are plain tiles.
export function PeriodTiles({ stats }: Readonly<{ stats: PeriodStats }>) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const router = useRouter();
  const language = currentLanguage();

  const valueOf = (tile: PeriodTile) => {
    if (tile.value === null) return NO_VALUE;
    if (tile.kind === 'percent') return formatPercent(tile.value, language);
    if (tile.kind === 'days') {
      return t('admin.stats.days', {
        count: tile.value,
        value: formatNumber(tile.value, language),
      });
    }
    return formatNumber(tile.value, language);
  };

  // Why a value is missing, written under the dash (and read by screen readers).
  const missingText = (tile: PeriodTile) =>
    tile.kind === 'days' ? t('admin.stats.noneClosed') : t('admin.stats.noBookings');

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
      {periodTiles(stats).map((tile) => {
        const label = t(`admin.stats.tiles.${tile.key}`);
        const value = valueOf(tile);
        let delta: string | undefined;
        if (tile.value === null) delta = missingText(tile);
        else if (tile.alert) delta = t('admin.overview.toHandle');
        const content = (
          <StatTile
            key={tile.key}
            label={label}
            value={value}
            delta={delta}
            deltaIcon={tile.value === null ? 'minus' : 'alert-circle'}
            tone={tile.alert ? 'alert' : 'default'}
            style={tile.target ? { flexGrow: 1 } : TILE_STYLE}
            testID={`period-${tile.key}`}
          />
        );
        if (!tile.target) return content;
        const target = tile.target;
        return (
          <Pressable
            key={tile.key}
            accessibilityRole="button"
            accessibilityLabel={delta ? `${label}, ${value}, ${delta}` : `${label}, ${value}`}
            accessibilityHint={t('admin.stats.openList')}
            onPress={() => router.navigate(target)}
            style={({ pressed }) => [
              TILE_STYLE,
              { minHeight: minTouchTarget, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            {content}
          </Pressable>
        );
      })}
    </View>
  );
}
