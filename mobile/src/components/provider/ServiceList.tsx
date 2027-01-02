import { Text, useWindowDimensions, View } from 'react-native';

import { isWideScreen, toRows } from '@/lib/layout';
import type { ProviderService } from '@/lib/providers';
import { useTheme } from '@/lib/theme';

import type { ProviderStrings } from './strings';

// One row per service, as in the design (`.svc`): the title on the start side, the price in Bricolage
// on the end side, a hairline between rows. Under the title: the description, and the duration when
// the provider gave one. A provider without a service shows a short message (the API does not list
// such a provider, so this is only a safety net). On a wide screen (a tablet) the services sit in two
// columns, a hairline between the rows; on a phone, one per row as before.
export function ServiceList({
  services,
  strings,
}: Readonly<{ services: readonly ProviderService[]; strings: ProviderStrings }>) {
  const { colors, typography, spacing, statRow, screen } = useTheme();
  const { width } = useWindowDimensions();
  const columns = isWideScreen(width, screen.wideFrom) ? 2 : 1;

  if (services.length === 0) {
    return <Text style={[typography.body, { color: colors.textMuted }]}>{strings.noServices}</Text>;
  }

  return (
    <View accessibilityRole="list">
      {toRows(services, columns).map((row, rowIndex) => (
        <View
          key={row[0].id}
          style={{
            flexDirection: 'row',
            gap: spacing.xl,
            borderTopWidth: rowIndex === 0 ? 0 : statRow.dividerWidth,
            borderTopColor: colors.line,
          }}
        >
          {row.map((service) => (
            <ServiceItem key={service.id} service={service} strings={strings} />
          ))}
          {/* An odd last service keeps the width of one column. */}
          {row.length < columns ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

function ServiceItem({
  service,
  strings,
}: Readonly<{ service: ProviderService; strings: ProviderStrings }>) {
  const { colors, typography, spacing } = useTheme();
  const price = strings.price(service);
  const duration = service.durationMin === null ? null : strings.duration(service.durationMin);

  return (
    <View
      accessible
      accessibilityLabel={[service.title, service.description, duration, price]
        .filter(Boolean)
        .join(', ')}
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: spacing.lg,
        paddingVertical: spacing.lg,
      }}
    >
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{service.title}</Text>
        {service.description !== '' ? (
          <Text style={[typography.small, { color: colors.textMuted }]}>{service.description}</Text>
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
}
