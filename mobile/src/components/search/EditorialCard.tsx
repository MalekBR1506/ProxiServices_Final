import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { FavouriteButton } from '@/components/favourites/FavouriteButton';
import { tradeFallbackColors } from '@/components/home/trade-fallback';
import { TradeFallbackIcon } from '@/components/home/TradeFallbackIcon';
import { tradePhoto } from '@/components/home/trade-photos';
import { Badge } from '@/components/ui';
import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { providerAccessibilityLabel, summarizeProvider } from './format';
import { PressableScale } from './PressableScale';
import type { ProviderListItem } from './types';
import { useOpenProvider } from './useOpenProvider';

// The 276 x 350 photo card of the "Le savoir-faire du quartier" rail (docs/design/screens/03-home-scrolled.png):
// the photo with the trade badge and the rating chip, then the name and the neighbourhood under it.
// There is no provider photo in the API, so the photo is the one of the provider's trade; "N ans de
// métier" is not shown either (no such field). The whole card opens provider/[id].
export function EditorialCard({
  provider,
  locale,
}: Readonly<{ provider: ProviderListItem; locale: AppLocale }>) {
  const { colors, typography, radius, search, home, isDark } = useTheme();
  const { editorial } = search;
  const openProvider = useOpenProvider();
  const summary = summarizeProvider(provider, locale);
  const photo = summary.categorySlug ? tradePhoto(summary.categorySlug) : null;

  return (
    <PressableScale
      onPress={() => openProvider(provider.id)}
      accessibilityLabel={providerAccessibilityLabel(summary, locale)}
      style={{ width: editorial.width }}
    >
      <View
        style={{
          width: editorial.width,
          height: editorial.height,
          borderRadius: editorial.radius,
          overflow: 'hidden',
          backgroundColor: photo
            ? colors.primaryDeep
            : tradeFallbackColors(colors, isDark).background,
        }}
      >
        {photo ? (
          <Image
            source={photo}
            contentFit="cover"
            transition={search.row.imageFade}
            cachePolicy="memory-disk"
            accessible={false}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <TradeFallbackIcon icon={provider.categories[0]?.icon} size={72} />
        )}
        {summary.categoryName ? (
          <Badge
            variant="trade"
            label={summary.categoryName}
            style={{ position: 'absolute', top: editorial.inset, start: editorial.inset }}
          />
        ) : null}
        {summary.rating ? (
          <View
            style={{
              position: 'absolute',
              top: editorial.inset,
              end: editorial.inset,
              flexDirection: 'row',
              alignItems: 'center',
              gap: editorial.chipGap,
              paddingVertical: editorial.chipPaddingVertical,
              paddingHorizontal: editorial.chipPaddingHorizontal,
              borderRadius: radius.full,
              backgroundColor: editorial.chipBackground,
            }}
          >
            <Text
              style={[
                typography.bodyStrong,
                { fontSize: editorial.chipFontSize, lineHeight: 16, color: home.onDark },
              ]}
            >
              {`★ ${summary.rating}`}
            </Text>
          </View>
        ) : null}
        <View style={{ position: 'absolute', end: editorial.inset, bottom: editorial.inset }}>
          <FavouriteButton providerId={provider.id} name={summary.name} onPhoto />
        </View>
      </View>
      <View style={{ marginTop: editorial.textMarginTop, gap: editorial.textGap }}>
        <Text
          numberOfLines={1}
          style={[
            typography.heading,
            {
              fontSize: editorial.nameFontSize,
              lineHeight: editorial.nameLineHeight,
              color: colors.text,
            },
          ]}
        >
          {summary.name}
        </Text>
        {summary.area ? (
          <Text
            numberOfLines={1}
            style={[
              typography.small,
              {
                fontSize: editorial.metaFontSize,
                lineHeight: editorial.metaLineHeight,
                color: colors.textMuted,
              },
            ]}
          >
            {summary.area}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}
