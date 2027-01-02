import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { I18nManager, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EvidencePanel } from '@/components/admin/EvidencePanel';
import { evidenceTexts } from '@/components/admin/evidence-strings';
import { loadError } from '@/components/admin/evidence-view';
import { useEvidence } from '@/components/admin/useEvidence';
import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { useAppLocale } from '@/lib/locale';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Preuves de la réservation" (task R33): everything an admin needs to decide a report, from
// GET /api/admin/bookings/{id}/evidence. Read only. A route of the (admin-screens) group: it opens
// on top of the admin tabs with a back arrow, and only an admin can open it (lib/auth-routes.ts).
// Opened from the report sheet with the booking id (and the report id, for the decision).
export default function EvidenceScreen() {
  const params = useLocalSearchParams<{ bookingId?: string }>();
  const bookingId = typeof params.bookingId === 'string' ? params.bookingId : '';
  const router = useRouter();
  const locale = useAppLocale();
  const texts = evidenceTexts(locale);
  const { colors, typography, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, retry } = useEvidence(bookingId);

  let body;
  if (state.status === 'loading') {
    body = <LoadingState variant="skeleton" rows={5} label={texts.loading} />;
  } else if (state.status === 'error') {
    body = <ErrorState code={state.code} message={loadError(state.code, texts)} onRetry={retry} />;
  } else {
    body = <EvidencePanel evidence={state.evidence} locale={locale} texts={texts} />;
  }

  return (
    <Screen scroll={false} padded={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.page,
          paddingBottom: spacing.md,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={texts.back}
          hitSlop={spacing.sm}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/reports'))}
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
          {texts.title}
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.page,
          paddingBottom: insets.bottom + spacing.xl,
          gap: spacing.lg,
        }}
      >
        {body}
      </ScrollView>
    </Screen>
  );
}
