import { Text, View } from 'react-native';

import { Badge, Card, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import { RefreshNotice } from './RefreshNotice';
import { statusLabels, statusVariants, tradeRequestStrings } from './trade-requests';
import type { TradeRequestsHook } from './useTradeRequests';

// The trade requests of the provider on the Profil tab: the text, a status badge (En attente, Acceptée,
// Refusée) and the reason when it was refused. The hook is called by the screen (pull to refresh).
export function TradeRequestsSection({ requests }: Readonly<{ requests: TradeRequestsHook }>) {
  const { colors, typography, spacing } = useTheme();
  const { state } = requests;

  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {tradeRequestStrings.title}
      </Text>
      <RefreshNotice message={requests.notice} />
      {state.status === 'loading' ? (
        <LoadingState variant="skeleton" rows={2} label={tradeRequestStrings.loading} />
      ) : null}
      {state.status === 'error' ? (
        <ErrorState
          title={tradeRequestStrings.errorTitle}
          message={state.message}
          onRetry={requests.retry}
        />
      ) : null}
      {state.status === 'ready' && state.data.length === 0 ? (
        <EmptyState
          title={tradeRequestStrings.emptyTitle}
          message={tradeRequestStrings.emptyMessage}
        />
      ) : null}
      {state.status === 'ready'
        ? state.data.map((item) => (
            <Card key={item.id} testID={`trade-request-${item.id}`}>
              <View style={{ gap: spacing.sm }}>
                <Text style={[typography.bodyStrong, { color: colors.text }]}>{item.text}</Text>
                <Badge label={statusLabels[item.status]} variant={statusVariants[item.status]} />
                {item.status === 'REFUSED' && item.reason !== null ? (
                  <Text style={[typography.small, { color: colors.textMuted }]}>
                    {tradeRequestStrings.refusedReason(item.reason)}
                  </Text>
                ) : null}
              </View>
            </Card>
          ))
        : null}
    </View>
  );
}
