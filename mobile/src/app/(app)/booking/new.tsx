import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { I18nManager, Pressable } from 'react-native';

import { BookingForm } from '@/components/booking/BookingForm';
import { firstParam } from '@/components/booking/form';
import { bookingStringsByLocale } from '@/components/booking/strings';
import { canBook } from '@/components/provider/booking';
import { getProviderStrings } from '@/components/provider/strings';
import { useProvider } from '@/components/provider/useProvider';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { getAppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

// Booking request of one provider, opened by "Réserver" on the provider page. Parameters: providerId,
// and optionally serviceId, then category, description and scheduledAt (an ISO 8601 slot) to prefill
// the form (the chatbot).
export default function NewBookingScreen() {
  const params = useLocalSearchParams<{
    providerId?: string;
    serviceId?: string;
    category?: string;
    description?: string;
    scheduledAt?: string;
    // Set by the map screen (pick-address): the chosen address and when it was chosen.
    pickedAddress?: string;
    pickedAt?: string;
  }>();
  const router = useRouter();
  const { user } = useAuth();
  const { colors, auth } = useTheme();
  const locale = getAppLocale();
  const strings = bookingStringsByLocale[locale];
  const providerStrings = getProviderStrings(locale);
  const providerId = firstParam(params.providerId);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const notFound = (
    <EmptyState
      icon="user-x"
      title={providerStrings.notFoundTitle}
      message={providerStrings.notFoundMessage}
      actionLabel={providerStrings.notFoundAction}
      onAction={goBack}
    />
  );

  let body;
  if (!canBook(user?.role)) {
    body = (
      <EmptyState icon="lock" title={strings.notClientTitle} message={strings.notClientMessage} />
    );
  } else if (providerId === '') {
    body = notFound;
  } else {
    body = (
      <ProviderBooking
        providerId={providerId}
        serviceId={firstParam(params.serviceId)}
        category={firstParam(params.category)}
        description={firstParam(params.description)}
        scheduledAt={firstParam(params.scheduledAt)}
        pickedAddress={firstParam(params.pickedAddress)}
        pickedAt={firstParam(params.pickedAt)}
        notFound={notFound}
      />
    );
  }

  return (
    <Screen testID="booking-screen">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={providerStrings.back}
        onPress={goBack}
        style={{
          width: auth.backSize,
          height: auth.backSize,
          borderRadius: auth.backSize / 2,
          backgroundColor: colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: auth.headerGap,
        }}
      >
        <Feather
          name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
          size={auth.backIconSize}
          color={colors.text}
        />
      </Pressable>
      {body}
    </Screen>
  );
}

// Loads the provider, then shows the form. Apart so that nothing is fetched without a provider id.
function ProviderBooking({
  providerId,
  serviceId,
  category,
  description,
  scheduledAt,
  pickedAddress,
  pickedAt,
  notFound,
}: Readonly<{
  providerId: string;
  serviceId: string;
  category: string;
  description: string;
  scheduledAt: string;
  pickedAddress: string;
  pickedAt: string;
  notFound: React.ReactNode;
}>) {
  const locale = getAppLocale();
  const providerStrings = getProviderStrings(locale);
  const { state, retry } = useProvider(providerId);

  if (state.status === 'loading') {
    return <LoadingState variant="skeleton" rows={3} label={providerStrings.loading} />;
  }
  if (state.status === 'notFound') return notFound;
  if (state.status === 'error') {
    return (
      <ErrorState
        code={state.code}
        title={providerStrings.loadErrorTitle}
        message={
          state.code === 'NETWORK_ERROR'
            ? providerStrings.errorNetwork
            : providerStrings.errorGeneric
        }
        retryLabel={providerStrings.retry}
        onRetry={retry}
      />
    );
  }
  return (
    <BookingForm
      provider={state.provider}
      askedServiceId={serviceId}
      askedDescription={description}
      askedCategorySlug={category}
      askedSlot={scheduledAt}
      pickedAddress={pickedAddress}
      pickedAt={pickedAt}
      locale={locale}
      strings={bookingStringsByLocale[locale]}
      providerStrings={providerStrings}
    />
  );
}
