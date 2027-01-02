import Feather from '@expo/vector-icons/Feather';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { I18nManager, Pressable, Share, Text, View } from 'react-native';

import { FavouriteButton } from '@/components/favourites/FavouriteButton';
import { BookBar } from '@/components/provider/BookBar';
import { bookingHref, canBook, dockPrice } from '@/components/provider/booking';
import { ProviderHeader } from '@/components/provider/ProviderHeader';
import { providerPath, shareContent, shareProvider } from '@/components/provider/share';
import { RatingSummary } from '@/components/provider/RatingSummary';
import { ReviewList } from '@/components/provider/ReviewList';
import { ServiceList } from '@/components/provider/ServiceList';
import { getProviderStrings } from '@/components/provider/strings';
import { useProvider } from '@/components/provider/useProvider';
import { EmptyState, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useAppLocale } from '@/lib/locale';
import { isProviderPaused } from '@/lib/providers';
import { minTouchTarget, useTheme } from '@/lib/theme';

// Public page of one provider (docs/design/screens/04-provider.png), fed by GET /api/providers/{id}.
// It lives in (app)/ because every logged-in user can open it, a client from the search and a
// provider or an admin from a link; the root layout guards the group (lib/auth-routes.ts).
export default function ProviderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const locale = useAppLocale();
  const strings = getProviderStrings(locale);
  const { state, retry } = useProvider(id);
  const { user } = useAuth();
  const toast = useToast();
  const [barHeight, setBarHeight] = useState(0);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const backButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.back}
      onPress={goBack}
      hitSlop={spacing.sm}
      style={{
        alignSelf: 'flex-start',
        minWidth: minTouchTarget,
        minHeight: minTouchTarget,
        marginStart: -spacing.sm,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
      }}
    >
      <Feather
        name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
        size={24}
        color={colors.text}
      />
      <Text style={[typography.bodyStrong, { color: colors.text }]}>{strings.back}</Text>
    </Pressable>
  );

  // Share: the name and the deep link of this page. Closing the sheet is not an error; a real failure
  // shows a short message.
  const share = async (name: string, id: string) => {
    const url = Linking.createURL(providerPath(id));
    const outcome = await shareProvider(
      (content) => Share.share(content),
      shareContent({ name }, url, strings),
    );
    if (outcome === 'failed') toast.show(strings.shareFailed, 'error');
  };

  const shareButton =
    state.status === 'ready' ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.shareLabel(state.provider.name)}
        onPress={() => void share(state.provider.name, state.provider.id)}
        style={{
          width: minTouchTarget,
          height: minTouchTarget,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surface,
        }}
      >
        <Feather name="share" size={20} color={colors.text} />
      </Pressable>
    ) : null;

  // The heart: only a logged-in client sees it.
  const favouriteButton =
    state.status === 'ready' ? (
      <FavouriteButton providerId={state.provider.id} name={state.provider.name} size="regular" />
    ) : null;

  // The header: back on the start side, heart and share on the end side (they swap in Arabic).
  const back = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      {backButton}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        {favouriteButton}
        {shareButton}
      </View>
    </View>
  );

  let body;
  if (state.status === 'loading') {
    body = <LoadingState variant="skeleton" rows={2} label={strings.loading} />;
  } else if (state.status === 'notFound') {
    body = (
      <EmptyState
        icon="user-x"
        title={strings.notFoundTitle}
        message={strings.notFoundMessage}
        actionLabel={strings.notFoundAction}
        onAction={goBack}
      />
    );
  } else if (state.status === 'error') {
    body = (
      <ErrorState
        code={state.code}
        title={strings.loadErrorTitle}
        message={state.code === 'NETWORK_ERROR' ? strings.errorNetwork : strings.errorGeneric}
        retryLabel={strings.retry}
        onRetry={retry}
      />
    );
  } else {
    const { provider } = state;
    body = (
      <View style={{ gap: spacing.xl }}>
        <ProviderHeader provider={provider} strings={strings} />
        {provider.bio !== '' ? (
          <View style={{ gap: spacing.sm }}>
            <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
              {strings.about}
            </Text>
            <Text style={[typography.body, { color: colors.text }]}>{provider.bio}</Text>
          </View>
        ) : null}
        <View style={{ gap: spacing.sm }}>
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
            {strings.services}
          </Text>
          <ServiceList services={provider.services} strings={strings} />
        </View>
        <View style={{ gap: spacing.lg }}>
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
            {strings.reviewsTitle}
          </Text>
          <RatingSummary provider={provider} strings={strings} />
          {provider.ratingCount > 0 ? (
            <ReviewList
              key={provider.id}
              providerId={provider.id}
              strings={strings}
              count={provider.ratingCount}
            />
          ) : null}
        </View>
      </View>
    );
  }

  // The booking bar: only for a client, and only once the provider is loaded.
  const showBar = state.status === 'ready' && canBook(user?.role);

  return (
    <View style={{ flex: 1 }}>
      <Screen
        testID="provider-screen"
        // Leave room under the content for the booking bar.
        contentStyle={{
          gap: spacing.lg,
          paddingBottom: showBar ? barHeight + spacing.xl : undefined,
        }}
      >
        {back}
        {body}
      </Screen>
      {state.status === 'ready' && showBar ? (
        <BookBar
          price={dockPrice(state.provider, strings)}
          providerName={state.provider.name}
          strings={strings}
          onBook={() => router.push(bookingHref(state.provider.id))}
          paused={isProviderPaused(state.provider)}
          onHeight={setBarHeight}
        />
      ) : null}
    </View>
  );
}
