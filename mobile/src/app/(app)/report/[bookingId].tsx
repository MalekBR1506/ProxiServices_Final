import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { ReportForm } from '@/components/reports/ReportForm';
import { EmptyState, Screen } from '@/components/ui';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Signaler un problème" (/report/<bookingId>): the client or the provider of a booking reports it.
// Opened from the booking screens. Open to any logged-in user like every screen of (app)/, but the
// server only accepts the two parties of the booking.
export default function ReportProblemScreen() {
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const { t } = useTranslation();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen testID="report-problem-screen" contentStyle={{ gap: spacing.lg }}>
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
          {t('reports.report')}
        </Text>
      </View>

      {bookingId ? (
        <ReportForm key={bookingId} bookingId={bookingId} onDone={goBack} />
      ) : (
        <EmptyState
          icon="flag"
          title={t('reports.screen.notFoundTitle')}
          message={t('reports.screen.notFoundText')}
          actionLabel={t('buttons.back')}
          onAction={goBack}
        />
      )}
    </Screen>
  );
}
