import Feather from '@expo/vector-icons/Feather';
import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, I18nManager, Pressable, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { favouritesListKeys } from '@/components/favourites/list';
import { useFavouriteList } from '@/components/favourites/useFavouriteList';
import { ProviderRow } from '@/components/search/ProviderRow';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import { useAuth } from '@/lib/auth';
import { canFavourite } from '@/lib/favourites';
import { homeHref } from '@/lib/auth-routes';
import { getAppLocale } from '@/lib/locale';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Mes favoris": the providers the client saved (GET /api/favourites), newest first, as the rows of the
// search. It lives in (app)/ like every screen that is not a tab, so the role is checked here: only a
// client stays. A heart taken off here makes the row go at once (shared store, lib/favourites.ts).
export default function FavouritesScreen() {
  const { user } = useAuth();
  if (!canFavourite(user)) return <Redirect href={homeHref(user)} />;
  return <FavouritesList />;
}

function FavouritesList() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, rows, retry, refresh, refreshing, notice } = useFavouriteList();
  const locale = getAppLocale();
  const strings = textsWith(t, favouritesListKeys);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.back}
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
          {strings.title}
        </Text>
      </View>
      {notice !== null ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
        >
          <Feather name="alert-circle" size={spacing.lg} color={colors.error} />
          <Text style={[typography.small, { color: colors.error, flexShrink: 1 }]}>{notice}</Text>
        </View>
      ) : null}
    </View>
  );

  let empty;
  if (state.status === 'loading') {
    empty = <LoadingState variant="skeleton" rows={3} label={strings.loading} />;
  } else if (state.status === 'error') {
    empty = <ErrorState title={strings.errorTitle} message={state.message} onRetry={retry} />;
  } else if (rows.length === 0) {
    empty = (
      <EmptyState
        icon="heart"
        title={strings.emptyTitle}
        message={strings.emptyMessage}
        actionLabel={strings.emptyAction}
        onAction={() => router.navigate('/search')}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        testID="favourites-list"
        data={rows}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <ProviderRow provider={item} locale={locale} divider={index < rows.length - 1} />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.text}
            colors={[colors.primary]}
            progressBackgroundColor={colors.surface}
            progressViewOffset={insets.top}
          />
        }
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + spacing.xl,
          paddingHorizontal: spacing.page,
          paddingBottom: insets.bottom + spacing.xl,
        }}
      />
    </View>
  );
}
