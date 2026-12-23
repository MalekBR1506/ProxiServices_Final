import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { PostGrid } from '@/components/portfolio/PostGrid';
import { ShareButton } from '@/components/portfolio/ShareButton';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatRow,
} from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useAppLocale } from '@/lib/locale';
import { APP_NAME, postsPath, readPosts, totalLikes, viewState } from '@/lib/portfolio';
import type { PublicProvider } from '@/lib/providers';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { useApiGet } from '@/lib/useApi';

type PostsAnswer = { items: unknown[]; total: number };

// The social profile of a provider: header (photo or initials, name, trade, rating), the counts of posts
// and likes, and the grid of their "Réalisations". Open to every logged-in user (the (app) group). The
// provider sees a "Publier" button on their own profile. Loading, empty (with a different text for the
// owner) and error states are all handled.
export default function PortfolioProfileScreen() {
  const { providerId } = useLocalSearchParams<{ providerId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const { user } = useAuth();
  const locale = useAppLocale();
  const { colors, typography, spacing, radius } = useTheme();
  const provider = useApiGet<PublicProvider>(
    providerId ? `/api/providers/${encodeURIComponent(providerId)}` : null,
  );
  const posts = useApiGet<PostsAnswer>(providerId ? postsPath(providerId) : null);
  // Only a provider asks for their own profile: its id says whether this is their own page.
  const mine = useApiGet<{ profile: { id: string } }>(
    user?.role === 'PROVIDER' ? '/api/provider/profile' : null,
  );

  const list = posts.data ? readPosts(posts.data.items) : [];
  const state = viewState(posts.data ? { items: list } : null, posts.error, posts.loading);
  const info = provider.data;
  const category = info?.categories[0];
  const trade = category
    ? locale === 'ar'
      ? category.nameAr
      : locale === 'en'
        ? category.nameEn
        : category.nameFr
    : '';
  const isOwner = mine.data !== null && mine.data.profile.id === providerId;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  let body;
  if (state === 'loading') {
    body = <LoadingState variant="skeleton" rows={3} label={t('portfolio.profileLoading')} />;
  } else if (state === 'error') {
    body = <ErrorState title={t('portfolio.errorTitle')} onRetry={posts.refresh} />;
  } else if (state === 'empty') {
    body = (
      <EmptyState
        icon="image"
        title={t('portfolio.emptyTitle')}
        message={isOwner ? t('portfolio.emptyOwn') : t('portfolio.emptyOther')}
        actionLabel={isOwner ? t('portfolio.emptyAction') : undefined}
        onAction={isOwner ? () => router.push('/portfolio/new' as never) : undefined}
      />
    );
  } else {
    body = <PostGrid posts={list} />;
  }

  return (
    <Screen padded contentStyle={{ gap: spacing.lg }} testID="portfolio-profile">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('buttons.back')}
          hitSlop={spacing.sm}
          onPress={goBack}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            marginStart: -spacing.md,
          }}
        >
          <Feather
            name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
            size={24}
            color={colors.text}
          />
        </Pressable>
        <Text
          accessibilityRole="header"
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {t('portfolio.profileTitle')}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <Avatar name={info?.name ?? ''} source={info?.avatarUrl ?? undefined} size="xl" />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text numberOfLines={2} style={[typography.heading, { color: colors.text }]}>
            {info?.name ?? ''}
          </Text>
          {trade !== '' ? (
            <Text style={[typography.body, { color: colors.textMuted }]}>{trade}</Text>
          ) : null}
        </View>
      </View>

      <StatRow
        stats={[
          { value: String(posts.data?.total ?? 0), label: t('portfolio.stats.posts') },
          { value: String(totalLikes(list)), label: t('portfolio.stats.likes') },
          {
            value: info && info.ratingCount > 0 ? info.ratingAvg.toFixed(1) : '–',
            label: t('portfolio.stats.rating'),
          },
        ]}
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {isOwner ? (
          <Button
            label={t('portfolio.emptyAction')}
            onPress={() => router.push('/portfolio/new' as never)}
            testID="portfolio-new"
          />
        ) : null}
        {info ? (
          <ShareButton
            label={t('portfolio.share.profile')}
            title={info.name}
            message={t('portfolio.share.profileMessage', { name: info.name, app: APP_NAME })}
            testID="portfolio-share"
          />
        ) : null}
      </View>

      {body}
    </Screen>
  );
}
