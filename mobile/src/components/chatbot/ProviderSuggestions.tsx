import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { chatPalette } from '@/components/chatbot/chat-palette';
import { Avatar } from '@/components/ui';
import { isRtlText, type ChatProvider } from '@/lib/chatbot';
import { metaParts, priceLabel, providerAccessibilityLabel } from '@/lib/chat-format';
import { dur, ease, useReduceMotion } from '@/lib/motion';
import { minTouchTarget, useTheme } from '@/lib/theme';

// The delay between two cards: they rise in one after the other (docs/design, "Assistant").
const STAGGER_MS = 70;

// One provider suggested by the assistant: initials (the API has no photo yet), name, rating, reviews and
// distance, and the lowest price. A tap opens the booking screen for this provider (onPress).
function ProviderCard({
  provider,
  index,
  reversed,
  onPress,
}: Readonly<{
  provider: ChatProvider;
  index: number;
  reversed: boolean;
  onPress?: (provider: ChatProvider) => void;
}>) {
  const { t } = useTranslation();
  const { colors, isDark, typography, spacing, radius } = useTheme();
  const palette = chatPalette(colors, isDark);
  const reduceMotion = useReduceMotion();
  const price = priceLabel(t, provider);

  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.delay(index * STAGGER_MS)
              .duration(dur.base)
              .easing(ease)
      }
    >
      <Pressable
        accessible
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={providerAccessibilityLabel(t, provider)}
        accessibilityHint={onPress ? t('chat.booking.cardHint') : undefined}
        disabled={!onPress}
        onPress={() => onPress?.(provider)}
        testID={`chat-provider-${provider.id}`}
        style={({ pressed }) => ({
          opacity: pressed ? 0.85 : 1,
          minHeight: minTouchTarget + spacing.xl,
          flexDirection: reversed ? 'row-reverse' : 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.lg,
          borderRadius: radius.quote,
          borderWidth: 1,
          borderColor: palette.cardBorder,
          backgroundColor: palette.cardBackground,
        })}
      >
        <Avatar name={provider.name} size="md" />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text numberOfLines={2} style={[typography.bodyStrong, { color: palette.cardText }]}>
            {provider.name}
          </Text>
          <Text style={[typography.small, { color: palette.cardMuted }]}>
            {metaParts(t, provider).join(' · ')}
          </Text>
        </View>
        {price ? (
          <Text style={[typography.bodyStrong, { color: palette.cardPrice }]}>{price}</Text>
        ) : null}
        {onPress ? (
          <Feather
            name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'}
            size={22}
            color={palette.cardMuted}
          />
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

// The cards under the bubble of an answer that suggests providers. A card row starts on the right in an
// RTL layout; when the message is in Arabic letters in an LTR layout, it is reversed, like the chips.
export function ProviderSuggestions({
  providers,
  text,
  onPressProvider,
}: Readonly<{
  providers: readonly ChatProvider[];
  text: string;
  onPressProvider?: (provider: ChatProvider) => void;
}>) {
  const { spacing } = useTheme();
  if (providers.length === 0) return null;
  const reversed = isRtlText(text) !== I18nManager.isRTL;

  return (
    <View testID="chat-provider-list" style={{ gap: spacing.md, marginTop: spacing.md }}>
      {providers.map((provider, index) => (
        <ProviderCard
          key={provider.id}
          provider={provider}
          index={index}
          reversed={reversed}
          onPress={onPressProvider}
        />
      ))}
    </View>
  );
}
