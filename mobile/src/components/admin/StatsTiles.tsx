import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { StatTile } from '@/components/ui';
import { overviewTiles, type AdminStats } from '@/lib/admin-stats';
import { formatNumber } from '@/lib/format';
import { useTheme } from '@/lib/theme';

// The four tiles of the admin overview, two per row (one per row would be too long on a small phone).
// Providers to approve and open reports use the dark "to handle" tile when there is at least one.
export function StatsTiles({ stats }: Readonly<{ stats: AdminStats }>) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
      {overviewTiles(stats).map((tile) => (
        <StatTile
          key={tile.key}
          label={t(`admin.overview.tiles.${tile.key}`)}
          value={formatNumber(tile.value)}
          delta={tile.alert ? t('admin.overview.toHandle') : undefined}
          deltaIcon="alert-circle"
          tone={tile.alert ? 'alert' : 'default'}
          style={{ flexGrow: 1, flexBasis: '45%', minWidth: 140 }}
          testID={`stat-${tile.key}`}
        />
      ))}
    </View>
  );
}
