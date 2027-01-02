import { Image } from 'expo-image';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Card } from '@/components/ui';
import type { AppLocale } from '@/lib/locale';
import { BOLD_LETTER_WIDTH, fitWordFontSize, scaledLineHeight } from '@/lib/layout';
import { useTheme } from '@/lib/theme';

import { Reveal } from './Reveal';
import { tradePhoto } from './trade-photos';
import { categoryName, providerCountLabel, type Category } from './trades';

// One tall photo card of the trades rail (132 x 176, radius 20): the photo, a dark gradient at the
// bottom and, on it, the name of the trade and "N artisans proches". The whole card is the button.
export function TradeCard({
  category,
  locale,
  index,
  onPress,
}: Readonly<{ category: Category; locale: AppLocale; index: number; onPress: () => void }>) {
  const { colors, typography, home } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { trades } = home;
  const photo = tradePhoto(category.slug);
  const name = categoryName(category, locale);
  const count = providerCountLabel(category.providerCount, locale);
  const delay = Math.min(index, trades.revealMax) * home.reveal.stagger;
  // Smaller for a long word, so "Électroménager" is never broken in two on the 132-wide card, also
  // with a bigger text size in the phone settings.
  const nameSize = fitWordFontSize(
    name,
    trades.cardWidth - trades.textPadding * 2,
    trades.nameFontSize,
    trades.nameMinFontSize,
    BOLD_LETTER_WIDTH,
    fontScale,
  );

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
          backgroundColor: colors.primaryDeep,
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
        ) : null}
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
                fontSize: nameSize,
                lineHeight: scaledLineHeight(trades.nameLineHeight, trades.nameFontSize, nameSize),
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
