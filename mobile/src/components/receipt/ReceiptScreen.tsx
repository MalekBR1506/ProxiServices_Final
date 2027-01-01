import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { ErrorState, LoadingState, Screen, SegmentedControl } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { defaultCopy, receiptPath, type ReceiptAnswer, type ReceiptCopy } from '@/lib/receipt';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { useApiGet } from '@/lib/useApi';

import { ReceiptTicket } from './ReceiptTicket';
import { ShareReceiptButton } from './ShareReceiptButton';

// "Reçu": the receipt of a finished job as a ticket, with two tabs, "Copie client" and "Copie artisan".
// The tab of the person who opens it is shown first. Only the screen: nothing is printed or shared yet.
export function ReceiptScreen({ bookingId }: Readonly<{ bookingId: string }>) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const { user } = useAuth();
  const { data, error, loading, refresh } = useApiGet<ReceiptAnswer>(receiptPath(bookingId));
  // The tab the person chose; before that, the copy of their role.
  const [chosen, setChosen] = useState<ReceiptCopy | null>(null);
  const copy = chosen ?? defaultCopy(user?.role);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  let body;
  if (data) {
    body = (
      <View style={{ gap: spacing.lg }}>
        <SegmentedControl<ReceiptCopy>
          options={[
            { value: 'client', label: t('receipt.copyClient') },
            { value: 'provider', label: t('receipt.copyProvider') },
          ]}
          value={copy}
          onChange={setChosen}
          accessibilityLabel={t('receipt.tabs')}
          testID="receipt-tabs"
        />
        <ReceiptTicket receipt={data.receipt} copy={copy} />
        <ShareReceiptButton receipt={data.receipt} />
      </View>
    );
  } else if (error && !loading) {
    body = (
      <ErrorState
        title={t('receipt.errorTitle')}
        message={t('receipt.errorMessage')}
        retryLabel={t('receipt.retry')}
        onRetry={refresh}
      />
    );
  } else {
    body = <LoadingState variant="skeleton" rows={4} label={t('receipt.loading')} />;
  }

  return (
    <Screen contentStyle={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('receipt.back')}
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
          {t('receipt.title')}
        </Text>
      </View>
      {body}
    </Screen>
  );
}
