import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Badge, Button, Card, Sheet } from '@/components/ui';
import { estimateAmounts, type Estimate } from '@/lib/estimate';
import { formatPriceRange } from '@/lib/format';
import { useTheme } from '@/lib/theme';

// The estimated price of a booking (M35). The client sees the estimate of the provider with "Confirmer
// l’estimation" and "Refuser" while it waits; refusing asks "Refuser l’estimation ?" first, because it
// cancels the booking. The provider sees the same card without buttons, and what the client answered.
//
// `onAnswer` calls PATCH /api/bookings/{id}/estimate (useEstimateAnswer) and answers true when it worked;
// on false the card shows an error line and the buttons stay.
export function EstimateCard({
  estimate,
  viewer,
  providerName,
  onAnswer,
}: Readonly<{
  estimate: Estimate;
  viewer: 'client' | 'provider';
  providerName?: string;
  onAnswer?: (decision: 'CONFIRMED' | 'REFUSED') => Promise<boolean>;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState<'CONFIRMED' | 'REFUSED' | null>(null);
  const [failed, setFailed] = useState(false);

  const { min, max } = estimateAmounts(estimate);
  const price = formatPriceRange(min, max);
  const canAnswer = viewer === 'client' && estimate.status === 'PENDING' && onAnswer !== undefined;

  const answer = async (decision: 'CONFIRMED' | 'REFUSED') => {
    if (!onAnswer || busy) return;
    setBusy(decision);
    setFailed(false);
    const worked = await onAnswer(decision);
    setBusy(null);
    if (decision === 'REFUSED') setAsking(false);
    if (!worked) setFailed(true);
  };

  const status =
    estimate.status === 'CONFIRMED'
      ? { variant: 'good' as const, label: t('estimate.card.confirmed') }
      : estimate.status === 'REFUSED'
        ? { variant: 'critical' as const, label: t('estimate.card.refused') }
        : null;

  const message =
    estimate.status === 'PENDING'
      ? viewer === 'client'
        ? t('estimate.card.pending', { name: providerName ?? '' })
        : t('estimate.card.pendingProvider')
      : viewer === 'provider'
        ? t(
            estimate.status === 'CONFIRMED'
              ? 'estimate.card.confirmedProvider'
              : 'estimate.card.refusedProvider',
          )
        : null;

  return (
    <Card testID="estimate-card">
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Feather name="tag" size={22} color={colors.text} />
          <Text
            accessibilityRole="header"
            style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}
          >
            {t('estimate.card.title')}
          </Text>
          {status ? <Badge variant={status.variant} label={status.label} /> : null}
        </View>
        <Text
          accessibilityLabel={`${t('estimate.card.title')}: ${price}`}
          style={[typography.title, { color: colors.text }]}
        >
          {price}
        </Text>
        {estimate.note ? (
          <View style={{ gap: spacing.xs }}>
            <Text style={[typography.small, { color: colors.textMuted }]}>
              {t('estimate.card.note')}
            </Text>
            <Text style={[typography.body, { color: colors.text }]}>{estimate.note}</Text>
          </View>
        ) : null}
        {message ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>{message}</Text>
        ) : null}
        {failed ? (
          <View
            accessibilityRole="alert"
            style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}
          >
            <Feather name="alert-circle" size={20} color={colors.error} />
            <Text style={[typography.small, { color: colors.error, flex: 1 }]}>
              {t('estimate.card.failed')}
            </Text>
          </View>
        ) : null}
        {canAnswer ? (
          <View style={{ gap: spacing.sm }}>
            <Button
              label={t('estimate.card.confirm')}
              variant="primary"
              loading={busy === 'CONFIRMED'}
              disabled={busy !== null}
              onPress={() => void answer('CONFIRMED')}
              testID="estimate-accept"
            />
            <Button
              label={t('estimate.card.refuse')}
              variant="ghost"
              disabled={busy !== null}
              onPress={() => setAsking(true)}
              testID="estimate-refuse"
            />
          </View>
        ) : null}
      </View>
      <Sheet
        visible={asking}
        onClose={() => (busy === null ? setAsking(false) : undefined)}
        title={t('estimate.card.refuseSheet.title')}
        closeLabel={t('estimate.card.refuseSheet.close')}
      >
        <View style={{ gap: spacing.lg }}>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            {t('estimate.card.refuseSheet.message')}
          </Text>
          <View style={{ gap: spacing.sm }}>
            <Button
              label={t('estimate.card.refuseSheet.confirm')}
              variant="critical"
              loading={busy === 'REFUSED'}
              disabled={busy !== null}
              onPress={() => void answer('REFUSED')}
              testID="estimate-refuse-confirm"
            />
            <Button
              label={t('estimate.card.refuseSheet.cancel')}
              variant="ghost"
              disabled={busy !== null}
              onPress={() => setAsking(false)}
              testID="estimate-refuse-cancel"
            />
          </View>
        </View>
      </Sheet>
    </Card>
  );
}
