import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import {
  FlatList,
  I18nManager,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatInput } from '@/components/chatbot/ChatInput';
import { chatPalette } from '@/components/chatbot/chat-palette';
import { MessageRow } from '@/components/chatbot/MessageRow';
import { QuickReplies } from '@/components/chatbot/QuickReplies';
import { TypingIndicator } from '@/components/chatbot/TypingIndicator';
import { useChat } from '@/components/chatbot/useChat';
import { ErrorState } from '@/components/ui';
import { isNearBottom, quickRepliesToShow, type ChatMessage } from '@/lib/chat';
import { minTouchTarget, useTheme } from '@/lib/theme';

// How long the scroll events of our own scrollToEnd are ignored (ms): longer than the animation.
const OWN_SCROLL_MS = 500;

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

  // The list follows the conversation while the reader is at the bottom: `following` is true until they
  // scroll up on purpose, and true again when they come back down or send a message. Scroll events that
  // our own scrolling (or the keyboard moving the list) causes are ignored for a moment, otherwise the
  // first one would look like "the reader went up" and stop the following.
  const following = useRef(true);
  const ignoreScrollUntil = useRef(0);

  // The real size of the scroll content (header, rows, footer with the chips) and of the visible part.
  // FlatList.scrollToEnd() does not use them: it adds the estimated end of the last row to the footer
  // height measured earlier, so right after an answer it stops above the chips. We scroll to the exact
  // offset instead.
  const contentHeight = useRef(0);
  const viewHeight = useRef(0);

  const scrollToEnd = () => {
    ignoreScrollUntil.current = Date.now() + OWN_SCROLL_MS;
    if (contentHeight.current === 0 || viewHeight.current === 0) {
      list.current?.scrollToEnd({ animated: true });
      return;
    }
    list.current?.scrollToOffset({
      offset: Math.max(0, contentHeight.current - viewHeight.current),
      animated: true,
    });
  };

  // The message of the client always comes into view, and follows from then on.
  const { messages, errorCode, sending } = chat;
  const lastRole = messages[messages.length - 1]?.role;
  useEffect(() => {
    if (lastRole !== 'user') return;
    following.current = true;
    scrollToEnd();
  }, [lastRole, messages.length]);

  // The keyboard shrinks the list: keep the end in view when the reader was there.
  useEffect(() => {
    const onKeyboard = () => {
      if (following.current) scrollToEnd();
    };
    const shown = Keyboard.addListener('keyboardDidShow', onKeyboard);
    const hidden = Keyboard.addListener('keyboardDidHide', onKeyboard);
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (Date.now() < ignoreScrollUntil.current) return;
    following.current = isNearBottom(event.nativeEvent);
  };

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
        renderItem={({ item }) => <MessageRow message={item} />}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        // The content grows after a new message is rendered: its text, the cards, the chips, the typing
        // dots, an error. Each time, the end comes into view if the reader is at the bottom.
        onContentSizeChange={(_width, height) => {
          contentHeight.current = height;
          if (following.current) scrollToEnd();
        }}
        onLayout={(event) => {
          viewHeight.current = event.nativeEvent.layout.height;
          if (following.current) scrollToEnd();
        }}
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          // The reader takes over: their next scroll events count again.
          ignoreScrollUntil.current = 0;
        }}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, overflow: 'hidden' }}
        contentContainerStyle={{ paddingHorizontal: spacing.page, gap: spacing.md }}
      />

      <ChatInput onSend={chat.send} sending={sending} />
    </KeyboardAvoidingView>
  );
}
