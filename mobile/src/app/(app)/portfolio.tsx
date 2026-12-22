import Feather from '@expo/vector-icons/Feather';
import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { MyPhotoItem } from '@/components/job-photos/MyPhotoItem';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { homeHref } from '@/lib/auth-routes';
import { MY_PHOTOS_PATH, type MyJobPhoto } from '@/lib/job-photos';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { useApiGet } from '@/lib/useApi';

// "Mes réalisations" (GET /api/provider/photos): every photo of the provider's jobs, newest first, each
// with a switch to show it or not in the "Réalisations" of the public profile. Every photo starts
// private: the text says the client's home can be on it. It lives in (app)/ like every screen that is
// not a tab, so the role is checked here: only a provider stays.
export default function PortfolioScreen() {
  const { user } = useAuth();
  if (user === null || user.role !== 'PROVIDER') return <Redirect href={homeHref(user)} />;
  return <MyPortfolio />;
}

function MyPortfolio() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const { data, error, loading, refresh } = useApiGet<{ items: MyJobPhoto[] }>(MY_PHOTOS_PATH);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/account'));

  let body;
  if (data === null && loading) {
    body = <LoadingState variant="skeleton" rows={3} label={t('jobPhotos.loading')} />;
  } else if (data === null || error) {
    body = <ErrorState title={t('jobPhotos.errorTitle')} onRetry={refresh} />;
  } else if (data.items.length === 0) {
    body = (
      <EmptyState
        icon="image"
        title={t('jobPhotos.emptyTitle')}
        message={t('jobPhotos.emptyText')}
        actionLabel={t('jobPhotos.emptyAction')}
        onAction={() => router.navigate('/requests')}
      />
    );
  } else {
    body = (
      <View>
        {data.items.map((photo) => (
          <MyPhotoItem key={photo.id} photo={photo} />
        ))}
      </View>
    );
  }

  return (
    <Screen contentStyle={{ gap: spacing.lg }} testID="portfolio-screen">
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
          numberOfLines={2}
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {t('jobPhotos.myTitle')}
        </Text>
      </View>
      <Text style={[typography.body, { color: colors.textMuted }]}>{t('jobPhotos.privacy')}</Text>
      {body}
    </Screen>
  );
}
