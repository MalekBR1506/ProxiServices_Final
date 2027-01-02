import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { FavouriteButton } from '@/components/favourites/FavouriteButton';
import { tradePhoto } from '@/components/home/trade-photos';
import { RankingReasons } from '@/components/search-ranking/RankingReasons';
import { Badge, PressableCard } from '@/components/ui';
import { type AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { providerAccessibilityLabel, summarizeProvider } from './format';
import { searchStrings } from './strings';
import type { ProviderListItem } from './types';
import { useOpenProvider } from './useOpenProvider';

// One result of the search (docs/design/screens/12-search-results.png): photo 96 x 112, name, rating,
// reviews and distance, a one-line description and the lowest price in accentText. The whole row
// opens provider/[id]: a PressableCard (chevron at the end, press state, button role and hint) without
// the cream surface, so the row keeps the hairline layout of the design. Not in the API, so not shown: the provider's own photo (the trade photo is
// used), "Libre aujourd'hui" (no availability) and the "/h" of the price (prices are per service).
export function ProviderRow({
  provider,
  locale,
  divider = true,
}: Readonly<{
  provider: ProviderListItem;
  locale: AppLocale;
  // The hairline under the row; turn it off for the last one.
  divider?: boolean;
}>) {
  const { colors, typography, search } = useTheme();
  const { row } = search;
  const strings = searchStrings[locale];
  const openProvider = useOpenProvider();
  const summary = summarizeProvider(provider, locale);
  const photo = summary.categorySlug ? tradePhoto(summary.categorySlug) : null;

  const meta = [
    { key: 'reviews', text: summary.reviews },
    { key: 'distance', text: summary.distance },
  ].filter((part) => part.text !== null);

  return (
    <PressableCard
      onPress={() => openProvider(provider.id)}
      accessibilityLabel={providerAccessibilityLabel(summary, locale)}
      accessibilityHint={strings.openHint}
      style={{
        backgroundColor: 'transparent',
        borderRadius: 0,
        padding: 0,
        paddingVertical: row.paddingVertical,
        borderBottomWidth: divider ? StyleSheet.hairlineWidth : 0,
        borderBottomColor: colors.line,
      }}
    >
      <View style={{ flexDirection: 'row', gap: row.gap }}>
        <View
          style={{
            width: row.photoWidth,
            height: row.photoHeight,
            borderRadius: row.photoRadius,
            overflow: 'hidden',
            backgroundColor: colors.primaryDeep,
          }}
        >
          {photo ? (
            <Image
              source={photo}
              contentFit="cover"
              transition={row.imageFade}
              cachePolicy="memory-disk"
              accessible={false}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </View>
        <View style={{ flex: 1, gap: row.textGap }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: row.metaGap }}>
            <Text
              numberOfLines={1}
              style={[
                typography.heading,
                {
                  flex: 1,
                  fontSize: row.nameFontSize,
                  lineHeight: row.nameLineHeight,
                  color: colors.text,
                },
              ]}
            >
              {summary.name}
            </Text>
            <FavouriteButton providerId={provider.id} name={summary.name} />
          </View>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              columnGap: row.metaGap,
            }}
          >
            {summary.rating ? (
              <Text
                style={[
                  typography.bodyStrong,
                  { fontSize: row.metaFontSize, lineHeight: 19, color: colors.accentText },
                ]}
              >
                {`★ ${summary.rating}`}
              </Text>
            ) : (
              <Badge variant="trade" label={strings.newProvider} />
            )}
            {meta.map((part) => (
              <Text
                key={part.key}
                style={[
                  typography.small,
                  { fontSize: row.metaFontSize, lineHeight: 19, color: colors.textMuted },
                ]}
              >
                {part.text}
              </Text>
            ))}
          </View>
          {summary.description ? (
            <Text
              numberOfLines={1}
              style={[
                typography.body,
                {
                  fontSize: row.descriptionFontSize,
                  lineHeight: row.descriptionLineHeight,
                  color: colors.textMuted,
                },
              ]}
            >
              {summary.description}
            </Text>
          ) : null}
          {summary.priceFrom ? (
            <Text
              numberOfLines={1}
              style={[
                typography.bodyStrong,
                { fontSize: row.priceFontSize, lineHeight: 22, color: colors.accentText },
              ]}
            >
              {summary.priceFrom}
            </Text>
          ) : null}
          <RankingReasons reasons={provider.reasons} />
        </View>
      </View>
    </PressableCard>
  );
}
