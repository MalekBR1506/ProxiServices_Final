import { Text, View } from 'react-native';

import { BadgeRow } from '@/components/badges/BadgeRow';
import { Avatar, Badge, StatRow } from '@/components/ui';
import { cardBadges, PROVIDER_BADGE_IDS, readProviderBadges } from '@/lib/badges';
import type { PublicProvider } from '@/lib/providers';
import { useTheme } from '@/lib/theme';

import { providerStats } from './stats';
import type { ProviderStrings } from './strings';

// Avatar (initials: the API has no photo), the "verified" line with the trade, the name, the
// delegation and the stats row (docs/design/screens/04-provider.png, without the photo and the facts
// the API does not have).
export function ProviderHeader({
  provider,
  strings,
}: Readonly<{ provider: PublicProvider; strings: ProviderStrings }>) {
  const { colors, typography, spacing } = useTheme();
  const trade = provider.categories.map(strings.categoryName).join(' · ');
  // Every badge, except "Vérifié": the line above already says it.
  const badges = cardBadges(readProviderBadges(provider.badges), PROVIDER_BADGE_IDS.length, [
    'VERIFIED',
  ]);

  return (
    <View style={{ gap: spacing.lg }}>
      <Avatar name={provider.name} size="xl" arched />
      <Badge
        variant="trade"
        icon="shield"
        label={trade === '' ? strings.verified : `${strings.verified} · ${trade}`}
      />
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {provider.name}
        </Text>
        {provider.delegation !== '' ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>{provider.delegation}</Text>
        ) : null}
      </View>
      <BadgeRow badges={badges} testID="provider-badges" />
      <StatRow stats={providerStats(provider, strings)} />
    </View>
  );
}
