import { ScrollView } from 'react-native';

import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { RailSection, railStatus } from './RailSection';
import { tradesStrings } from './strings';
import { TradeCard } from './TradeCard';
import { useCategories } from './useCategories';

// "Métiers" on the home screen (docs/design/screens/02-home.png): a horizontal snap list of tall
// photo cards from GET /api/categories. Tapping a card calls onSelect with the category slug.
export function TradesRail({
  locale,
  onSelect,
}: Readonly<{ locale: AppLocale; onSelect: (slug: string) => void }>) {
  const { spacing, radius, home } = useTheme();
  const { trades } = home;
  const text = tradesStrings[locale];
  const { data, error, loading, refresh } = useCategories();

  return (
    <RailSection
      title={text.title}
      status={railStatus({ data, error, loading })}
      messages={text}
      onRetry={refresh}
      skeleton={{
        count: trades.skeletonCount,
        width: trades.cardWidth,
        height: trades.cardHeight,
        borderRadius: radius.categoryCard,
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={trades.cardWidth + trades.gap}
        snapToAlignment="start"
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: spacing.page, gap: trades.gap }}
      >
        {data?.map((category, index) => (
          <TradeCard
            key={category.id}
            category={category}
            locale={locale}
            index={index}
            onPress={() => onSelect(category.slug)}
          />
        ))}
      </ScrollView>
    </RailSection>
  );
}
