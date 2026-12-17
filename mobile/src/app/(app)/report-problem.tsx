import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { ReportForm } from '@/components/reports/ReportForm';
import { EmptyState, Screen } from '@/components/ui';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Signaler un problème": a client reports one of their bookings. The route is
// /report-problem?bookingId=<id>; the booking screens (I7, I8) link to it. Open to any logged-in user
// like every screen of (app)/, but the server only accepts a client, and only for their own booking.
export default function ReportProblemScreen() {
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const { bookingId } = useLocalSearchParams<{ bookingId?: string }>();

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen testID="report-problem-screen" contentStyle={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour"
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
          Signaler un problème
        </Text>
      </View>

      {bookingId ? (
        <ReportForm bookingId={bookingId} onDone={goBack} />
      ) : (
        <EmptyState
          icon="flag"
          title="Réservation introuvable"
          message="Ouvrez le signalement depuis une de vos réservations."
          actionLabel="Retour"
          onAction={goBack}
        />
      )}
    </Screen>
  );
}
