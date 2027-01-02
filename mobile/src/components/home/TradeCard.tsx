import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { Reveal } from './Reveal';
import { tradeFallbackColors } from './trade-fallback';
import { TradeFallbackIcon } from './TradeFallbackIcon';
import { tradePhoto } from './trade-photos';
import { categoryName, providerCountLabel, type Category } from './trades';

// A trade without a photo shows its icon: 48 points, moved up by 64 so its centre is 56 points from the
// top, above the text (the text of a two-line name starts at 92).
const FALLBACK_ICON_SIZE = 48;
const FALLBACK_ICON_LIFT = 64;

// One tall photo card of the trades rail (132 x 176, radius 20): the photo, a dark gradient at the
// bottom and, on it, the name of the trade and "N artisans proches". The whole card is the button.
export function TradeCard({
  category,
  locale,
  index,
  onPress,
}: Readonly<{ category: Category; locale: AppLocale; index: number; onPress: () => void }>) {
  const { colors, typography, home, isDark } = useTheme();
  const { trades } = home;
  const photo = tradePhoto(category.slug);
  const name = categoryName(category, locale);
  const count = providerCountLabel(category.providerCount, locale);
  const delay = Math.min(index, trades.revealMax) * home.reveal.stagger;

  return (
    <Reveal delay={delay}>
      <Card
        flush
        size="sm"
        onPress={onPress}
        accessibilityLabel={`${name}, ${count}`}
        style={{
          width: trades.cardWidth,
          height: trades.cardHeight,
          backgroundColor: photo
            ? colors.primaryDeep
            : tradeFallbackColors(colors, isDark).background,
        }}
      >
        {photo ? (
          <Image
            source={photo}
            contentFit="cover"
            transition={trades.imageFade}
            cachePolicy="memory-disk"
            accessible={false}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <TradeFallbackIcon
            icon={category.icon}
            size={FALLBACK_ICON_SIZE}
            lift={FALLBACK_ICON_LIFT}
          />
        )}
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundImage: trades.shade }]}
        />
        <View
          pointerEvents="none"
          style={{
            flex: 1,
            justifyContent: 'flex-end',
            padding: trades.textPadding,
            gap: trades.textGap,
          }}
        >
          <Text
            numberOfLines={2}
            style={[
              typography.bodyStrong,
              {
                fontSize: trades.nameFontSize,
                lineHeight: trades.nameLineHeight,
                color: home.onDark,
              },
            ]}
          >
            {name}
          </Text>
          <Text
            numberOfLines={2}
            style={[
              typography.small,
              {
                fontSize: trades.countFontSize,
                lineHeight: trades.countLineHeight,
                color: home.hero.greeting,
              },
            ]}
          >
            {count}
          </Text>
        </View>
      </Card>
    </Reveal>
  );
}
