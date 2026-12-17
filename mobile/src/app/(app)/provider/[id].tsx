import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { ProviderHeader } from '@/components/provider/ProviderHeader';
import { RatingSummary } from '@/components/provider/RatingSummary';
import { ReviewList } from '@/components/provider/ReviewList';
import { ServiceList } from '@/components/provider/ServiceList';
import { getProviderStrings } from '@/components/provider/strings';
import { useProvider } from '@/components/provider/useProvider';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { minTouchTarget, useTheme } from '@/lib/theme';

// Public page of one provider (docs/design/screens/04-provider.png), fed by GET /api/providers/{id}.
// It lives in (app)/ because every logged-in user can open it, a client from the search and a
// provider or an admin from a link; the root layout guards the group (lib/auth-routes.ts).
export default function ProviderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, typography, spacing } = useTheme();
  const strings = getProviderStrings();
  const { state, retry } = useProvider(id);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const back = (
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
          <ReviewList reviews={provider.reviews} strings={strings} />
        </View>
      </View>
    );
  }

  return (
    <Screen testID="provider-screen" contentStyle={{ gap: spacing.lg }}>
      {back}
      {body}
    </Screen>
  );
}
