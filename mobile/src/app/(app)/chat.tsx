import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import {
  FlatList,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatInput } from '@/components/chatbot/ChatInput';
import { chatPalette } from '@/components/chatbot/chat-palette';
import { MessageBubble } from '@/components/chatbot/MessageBubble';
import { QuickReplies } from '@/components/chatbot/QuickReplies';
import { TypingIndicator } from '@/components/chatbot/TypingIndicator';
import { useChat } from '@/components/chatbot/useChat';
import { ErrorState } from '@/components/ui';
import { quickRepliesToShow, type ChatMessage } from '@/lib/chat';
import { minTouchTarget, useTheme } from '@/lib/theme';

// The assistant: the client describes the problem in French, Arabic or derja. The screen follows the app
// theme (chat-palette.ts): light in light mode, the deep olive of docs/design/screens/09-assistant.png in
// dark mode. A route of the (app) group: any logged-in user can open it.
export default function ChatScreen() {
  const router = useRouter();
  const { colors, isDark, typography, spacing, radius } = useTheme();
  const palette = chatPalette(colors, isDark);
  const insets = useSafeAreaInsets();
  const chat = useChat();
  const list = useRef<FlatList<ChatMessage>>(null);

  // The newest bubble (or the error under it) always comes into view.
  const { messages, errorCode, sending } = chat;
  useEffect(() => {
    list.current?.scrollToEnd({ animated: true });
  }, [messages.length, errorCode, sending]);

  const header = (
    <View style={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
      <Text accessibilityRole="header" style={[typography.title, { color: palette.title }]}>
        Dites-nous ce qui ne va pas.
      </Text>
      <Text style={[typography.body, { color: palette.subtitle }]}>
        En français, en arabe ou en derja.
      </Text>
    </View>
  );

  // Under the last bubble: the typing indicator while the assistant answers, the error with Réessayer,
  // or the quick replies of the last answer (one tap sends the text).
  const replies = quickRepliesToShow(messages, sending, errorCode);
  const footer = (
    <>
      {sending ? <TypingIndicator /> : null}
      {errorCode ? <ErrorState compact code={errorCode} onRetry={chat.retry} /> : null}
      <QuickReplies replies={replies} onPick={chat.send} />
    </>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: palette.screen }}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* The top bar has a solid background above the list: the messages and the title scroll under it
          and never show through. */}
      <View
        style={{
          zIndex: 1,
          elevation: 1,
          backgroundColor: palette.screen,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: insets.top + spacing.sm,
          paddingHorizontal: spacing.page,
          paddingBottom: spacing.lg,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour"
          hitSlop={spacing.sm}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: palette.backButton,
            borderWidth: 1,
            borderColor: palette.backButtonBorder,
          }}
        >
          <Feather
            name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
            size={24}
            color={palette.backIcon}
          />
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: spacing.sm,
              height: spacing.sm,
              borderRadius: radius.full,
              backgroundColor: palette.labelDot,
            }}
          />
          <Text style={[typography.bodyStrong, { color: palette.label }]}>Assistant</Text>
        </View>
      </View>

      <FlatList
        ref={list}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <MessageBubble message={item} />}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, overflow: 'hidden' }}
        contentContainerStyle={{ paddingHorizontal: spacing.page, gap: spacing.md }}
      />

      <ChatInput onSend={chat.send} sending={sending} />
    </KeyboardAvoidingView>
  );
}
