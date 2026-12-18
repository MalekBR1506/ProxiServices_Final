import { Text, View } from 'react-native';

import type { ProviderService } from '@/lib/providers';
import { useTheme } from '@/lib/theme';

import type { ProviderStrings } from './strings';

// One row per service, as in the design (`.svc`): the title on the start side, the price in Bricolage
// on the end side, a hairline between rows. Under the title: the description, and the duration when
// the provider gave one. A provider without a service shows a short message (the API does not list
// such a provider, so this is only a safety net).
export function ServiceList({
  services,
  strings,
}: Readonly<{ services: readonly ProviderService[]; strings: ProviderStrings }>) {
  const { colors, typography, spacing, statRow } = useTheme();

  if (services.length === 0) {
    return <Text style={[typography.body, { color: colors.textMuted }]}>{strings.noServices}</Text>;
  }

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
            accessibilityLabel={[service.title, service.description, duration, price]
              .filter(Boolean)
              .join(', ')}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: spacing.lg,
              paddingVertical: spacing.lg,
              borderTopWidth: index === 0 ? 0 : statRow.dividerWidth,
              borderTopColor: colors.line,
            }}
          >
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>{service.title}</Text>
              {service.description !== '' ? (
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {service.description}
                </Text>
              ) : null}
              {duration !== null ? (
                <Text style={[typography.small, { color: colors.textMuted }]}>{duration}</Text>
              ) : null}
            </View>
            <Text
              style={[
                typography.heading,
                {
                  fontSize: 17,
                  lineHeight: 24,
                  color: colors.text,
                  flexShrink: 0,
                  maxWidth: '45%',
                },
              ]}
            >
              {price}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
