import { Text, View } from 'react-native';

import type { ProviderService } from '@/lib/providers';
import { useTheme } from '@/lib/theme';

import type { ProviderStrings } from './strings';

// One row per service, as in the design: the title on the start side, the price in Bricolage on the
// end side, a hairline between rows. The duration, when the provider gave one, is under the title.
export function ServiceList({
  services,
  strings,
}: Readonly<{ services: readonly ProviderService[]; strings: ProviderStrings }>) {
  const { colors, typography, spacing, statRow } = useTheme();

  return (
    <View accessibilityRole="list">
      {services.map((service, index) => {
        const price = strings.price(service);
        const duration =
          service.durationMin === null ? null : strings.duration(service.durationMin);
        return (
          <View
            key={service.id}
            accessible
            accessibilityLabel={[service.title, price, duration].filter(Boolean).join(', ')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing.lg,
              paddingVertical: spacing.lg,
              borderTopWidth: index === 0 ? 0 : statRow.dividerWidth,
              borderTopColor: colors.line,
            }}
          >
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={[typography.body, { color: colors.text }]}>{service.title}</Text>
              {duration !== null ? (
                <Text style={[typography.small, { color: colors.textMuted }]}>{duration}</Text>
              ) : null}
            </View>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>{price}</Text>
          </View>
        );
      })}
    </View>
  );
}
