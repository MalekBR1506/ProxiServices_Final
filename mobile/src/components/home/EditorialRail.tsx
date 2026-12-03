import { ScrollView } from 'react-native';

import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';
import { useApiGet } from '@/lib/useApi';
import { EditorialCard } from '@/components/search/EditorialCard';
import { searchStrings } from '@/components/search/strings';
import type { ProviderListItem } from '@/components/search/types';

import { RailSection, railStatus } from './RailSection';
import { Reveal } from './Reveal';

// "Le savoir-faire du quartier" on the home screen (docs/design/screens/03-home-scrolled.png): the best
// rated providers, first page of GET /api/providers?sort=rating, as a snap list of editorial cards.
export function EditorialRail({ locale }: Readonly<{ locale: AppLocale }>) {
  const { spacing, radius, search, home } = useTheme();
  const { editorial } = search;
  const text = searchStrings[locale].rail;
  const { data, error, loading, refresh } = useApiGet<{ items: ProviderListItem[] }>(
    '/api/providers?sort=rating',
  );
  const items = Array.isArray(data?.items) ? data.items : null;

  return (
    <RailSection
      title={text.title}
      status={railStatus({
        data: items,
        error: error || (data !== null && items === null),
        loading,
      })}
      messages={text}
      onRetry={refresh}
      skeleton={{
        count: 2,
        width: editorial.width,
        height: editorial.height,
        borderRadius: radius.editorialCard,
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={editorial.width + editorial.gap}
        snapToAlignment="start"
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: spacing.page, gap: editorial.gap }}
      >
        {items?.map((provider, index) => (
          <Reveal
            key={provider.id}
            delay={Math.min(index, home.trades.revealMax) * home.reveal.stagger}
          >
            <EditorialCard provider={provider} locale={locale} />
          </Reveal>
        ))}
      </ScrollView>
    </RailSection>
  );
}
