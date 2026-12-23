import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { chatPalette } from '@/components/chatbot/chat-palette';
import { MAX_MESSAGE_LENGTH, isRtlText } from '@/lib/chatbot';
import { minTouchTarget, useTheme } from '@/lib/theme';

// The bar at the bottom of the assistant screen: a rounded pill field with no label and a round
// terracotta send button, as in any chat. The colours follow the app theme (chat-palette.ts).
// `onSend` returns false when it did not send (empty text, or a message is already on its way): the
// text then stays in the field.
export function ChatInput({
  onSend,
  sending,
}: Readonly<{ onSend: (text: string) => boolean; sending: boolean }>) {
  const { t } = useTranslation();
  const { colors, isDark, typography, spacing, radius } = useTheme();
  const palette = chatPalette(colors, isDark);
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);

  const canSend = text.trim().length > 0 && !sending;

  const submit = () => {
    if (onSend(text)) setText('');
  };

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: spacing.sm,
        paddingHorizontal: spacing.page,
        paddingTop: spacing.md,
        paddingBottom: insets.bottom + spacing.md,
      }}
    >
      <View
        style={{
          flex: 1,
          minHeight: minTouchTarget,
          maxHeight: minTouchTarget * 3,
          justifyContent: 'center',
          paddingHorizontal: spacing.lg,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: focused ? palette.inputBorderFocused : palette.inputBorder,
          backgroundColor: palette.inputBackground,
        }}
      >
        <TextInput
          value={text}
          onChangeText={setText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={t('chat.input.placeholder')}
          placeholderTextColor={palette.inputPlaceholder}
          selectionColor={palette.inputSelection}
          multiline
          maxLength={MAX_MESSAGE_LENGTH}
          returnKeyType="default"
          accessibilityLabel={t('chat.input.label')}
          testID="chat-input"
          style={[
            typography.body,
            {
              color: palette.inputText,
              paddingVertical: spacing.sm,
              // What the client types in Arabic letters is written from right to left.
              textAlign: isRtlText(text) ? 'right' : 'left',
              writingDirection: isRtlText(text) ? 'rtl' : 'ltr',
            },
          ]}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('chat.input.send')}
        accessibilityState={{ disabled: !canSend, busy: sending }}
        disabled={!canSend}
        onPress={submit}
        testID="chat-send"
        style={({ pressed }) => ({
          width: minTouchTarget,
          height: minTouchTarget,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor:
            canSend || sending ? palette.sendBackground : palette.sendDisabledBackground,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {sending ? (
          <ActivityIndicator color={palette.sendIcon} />
        ) : (
          <Feather
            name="send"
            size={spacing.xl}
            color={canSend ? palette.sendIcon : palette.sendDisabledIcon}
          />
        )}
      </Pressable>
    </View>
  );
}
