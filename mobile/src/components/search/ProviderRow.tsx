import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { BadgeRow, badgeLabels } from '@/components/badges/BadgeRow';
import { FavouriteButton } from '@/components/favourites/FavouriteButton';
import { tradePhoto } from '@/components/home/trade-photos';
import { Badge } from '@/components/ui';
import { cardBadges, readProviderBadges } from '@/lib/badges';
import { type AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { providerAccessibilityLabel, summarizeProvider } from './format';
import { PressableScale } from './PressableScale';
import { searchStrings } from './strings';
import type { ProviderListItem } from './types';
import { useOpenProvider } from './useOpenProvider';

// One result of the search (docs/design/screens/12-search-results.png): photo 96 x 112, name, rating,
// reviews and distance, a one-line description and the lowest price in accentText. The whole row
// opens provider/[id]. Not in the API, so not shown: the provider's own photo (the trade photo is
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
  const { t } = useTranslation();
  const { row } = search;
  const strings = searchStrings[locale];
  const openProvider = useOpenProvider();
  const summary = summarizeProvider(provider, locale);
  const photo = summary.categorySlug ? tradePhoto(summary.categorySlug) : null;
  // Two badges at most. Not "Vérifié": every provider of the search is. Not "Nouveau sur …" when the
  // row already shows "Nouveau" in place of the rating.
  const badges = cardBadges(
    readProviderBadges(provider.badges),
    2,
    summary.rating ? ['VERIFIED'] : ['VERIFIED', 'NEW'],
  );
  const spoken = [providerAccessibilityLabel(summary, locale), ...badgeLabels(t, badges)].join(
    '. ',
  );

  const meta = [
    { key: 'reviews', text: summary.reviews },
    { key: 'distance', text: summary.distance },
  ].filter((part) => part.text !== null);

  return (
    <PressableScale onPress={() => openProvider(provider.id)} accessibilityLabel={spoken}>
      <View
        style={{
          flexDirection: 'row',
          gap: row.gap,
          paddingVertical: row.paddingVertical,
          borderBottomWidth: divider ? StyleSheet.hairlineWidth : 0,
          borderBottomColor: colors.line,
        }}
      >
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
          <BadgeRow badges={badges} />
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
        </View>
      </View>
    </PressableScale>
  );
}
