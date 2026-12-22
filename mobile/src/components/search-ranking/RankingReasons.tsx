import { View } from 'react-native';

import { Badge } from '@/components/ui';
import type { AppLocale } from '@/lib/locale';
import { spacing } from '@/lib/theme';

import { reasonChips } from './reasons';

// Up to two short chips under a provider card that say why it is ranked high: "Proche", "Très bien
// noté", "Dispo aujourd'hui". Each chip has an icon and a word, so the colour never carries the
// meaning. Draws nothing when the API sent no reason (any sort other than `best`). Neutral badges use
// the theme tokens, so light and dark mode and the Arabic mirroring come from the kit.
export function RankingReasons({
  reasons,
  locale,
}: Readonly<{
  // `reasons` of the provider as the API sends it (absent unless sort=best).
  reasons: readonly string[] | null | undefined;
  locale: AppLocale;
}>) {
  const chips = reasonChips(reasons, locale);
  if (chips.length === 0) return null;

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {chips.map((chip) => (
        <Badge
          key={chip.reason}
          variant="neutral"
          label={chip.label}
          icon={chip.icon}
          testID={`ranking-reason-${chip.reason}`}
        />
      ))}
    </View>
  );
}
