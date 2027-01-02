import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, Skeleton, SkeletonBlock } from '@/components/ui';
import { useTheme } from '@/lib/theme';

export type RailStatus = 'loading' | 'error' | 'empty' | 'ready';

// The state of a rail from a request: a list to show wins (also when a retry fails), then the error,
// then "loaded but empty", else it is still loading.
export function railStatus({
  data,
  error,
  loading,
}: Readonly<{ data: readonly unknown[] | null; error: boolean; loading: boolean }>): RailStatus {
  if (data && data.length > 0) return 'ready';
  if (error) return 'error';
  if (data && !loading) return 'empty';
  return 'loading';
}

export type RailMessages = Readonly<{
  loading: string;
  error: string;
  retry: string;
  empty: string;
}>;

// A titled section of the home screen that holds a horizontal rail: the title, then the rail
// (`children`) when there is data, or a skeleton, an error card with a retry button, or an empty
// message (proxiservice-screen, "Required states").
export function RailSection({
  title,
  status,
  messages,
  onRetry,
  skeleton,
  children,
}: Readonly<{
  title: string;
  status: RailStatus;
  messages: RailMessages;
  onRetry: () => void;
  skeleton: Readonly<{ count: number; width: number; height: number; borderRadius: number }>;
  children: ReactNode;
}>) {
  const { colors, typography, spacing, home } = useTheme();
  const { trades } = home;

  let body: ReactNode;
  if (status === 'ready') {
    body = children;
  } else if (status === 'empty') {
    body = (
      <View style={{ paddingHorizontal: spacing.page }}>
        <Text style={[typography.body, { color: colors.textMuted }]}>{messages.empty}</Text>
      </View>
    );
  } else if (status === 'error') {
    body = (
      <View style={{ paddingHorizontal: spacing.page }}>
        <Card style={{ gap: trades.errorGap }}>
          <Text accessibilityLiveRegion="polite" style={[typography.body, { color: colors.error }]}>
            {messages.error}
          </Text>
          <Button variant="primary" size="sm" label={messages.retry} onPress={onRetry} />
        </Card>
      </View>
    );
  } else {
    // The first load: cards of the real size in one Skeleton (#87), so nothing jumps.
    body = (
      <Skeleton
        label={messages.loading}
        style={{ flexDirection: 'row', paddingHorizontal: spacing.page, gap: trades.gap }}
      >
        {Array.from({ length: skeleton.count }, (_, index) => (
          <SkeletonBlock
            key={index}
            width={skeleton.width}
            height={skeleton.height}
            radius={skeleton.borderRadius}
          />
        ))}
      </Skeleton>
    );
  }

  return (
    <View style={{ paddingTop: trades.paddingTop }}>
      <Text
        accessibilityRole="header"
        style={[
          typography.heading,
          { color: colors.text, marginHorizontal: spacing.page, marginBottom: trades.headingGap },
        ]}
      >
        {title}
      </Text>
      {body}
    </View>
  );
}
