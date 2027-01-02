import { ScrollView } from 'react-native';

import { Chip } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import type { SearchFilters } from './filters';
import type { ScreenStrings } from './screen-strings';

// The place of the search, under the category tiles (R26): anywhere, the phone, or a pin put on the
// map. The area of the searched point shows on the place chip of the filter row and in the count.
export function LocationRow({
  filters,
  text,
  onChange,
  onPickOnMap,
}: Readonly<{
  filters: SearchFilters;
  text: ScreenStrings;
  onChange: (next: SearchFilters) => void;
  onPickOnMap: () => void;
}>) {
  const { search } = useTheme();
  const { location } = filters;

  return (
    <ScrollView
      horizontal
      accessibilityLabel={text.sheet.location}
      showsHorizontalScrollIndicator={false}
      style={{ marginTop: search.screen.chipsMarginTop }}
      contentContainerStyle={{ gap: search.screen.chipsGap }}
    >
      <Chip
        label={text.sheet.locationAny}
        selected={location === null}
        onPress={() => onChange({ ...filters, location: null })}
      />
      <Chip
        icon="crosshair"
        label={text.location.me}
        selected={location?.kind === 'me'}
        onPress={() => onChange({ ...filters, location: { kind: 'me' } })}
      />
      {location?.kind === 'pin' ? <Chip icon="map-pin" label={text.location.pin} selected /> : null}
      <Chip icon="map" label={text.location.pickOnMap} onPress={onPickOnMap} />
    </ScrollView>
  );
}
