import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  I18nManager,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { ChatInput } from '@/components/chatbot/ChatInput';
import { chatPalette } from '@/components/chatbot/chat-palette';
import { MessageRow } from '@/components/chatbot/MessageRow';
import { QuickReplies } from '@/components/chatbot/QuickReplies';
import { TypingIndicator } from '@/components/chatbot/TypingIndicator';
import { useChat } from '@/components/chatbot/useChat';
import { ErrorState } from '@/components/ui';
import {
  collapseProgress,
  isNearBottom,
  quickRepliesToShow,
  type ChatMessage,
} from '@/lib/chatbot';
import { useReduceMotion } from '@/lib/motion';
import { minTouchTarget, useTheme } from '@/lib/theme';

// How long the scroll events of our own scrollToEnd are ignored (ms): longer than the animation.
const OWN_SCROLL_MS = 500;

// The assistant: the client describes the problem in French, Arabic or derja. The screen follows the app
// theme (chat-palette.ts): light in light mode, the deep olive of docs/design/screens/09-assistant.png in
// dark mode. A route of the (app) group: any logged-in user can open it.
export default function ChatScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, isDark, typography, spacing, radius } = useTheme();
  const palette = chatPalette(colors, isDark);
  const insets = useSafeAreaInsets();
  const chat = useChat();
  const reduceMotion = useReduceMotion();
  const list = useRef<FlatList<ChatMessage>>(null);

  // The large title collapses into the top bar while the list scrolls: `scrollY` and `titleHeight` live on
  // the UI thread (the scroll handler below), so the animation never waits for the JS thread. `collapsed`
  // is only for screen readers: the small title is hidden from them until it shows.
  const scrollY = useSharedValue(0);
  const titleHeight = useSharedValue(0);
  const [collapsed, setCollapsed] = useState(false);
  const titleHeightJs = useRef(0);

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

  // Called from the scroll handler with plain numbers (scheduleOnRN): the follow logic stays on the JS
  // thread, as before.
  const onScrollJs = (y: number, contentSizeHeight: number, layoutHeight: number) => {
    setCollapsed(collapseProgress(y, titleHeightJs.current, true) === 1);
    if (Date.now() < ignoreScrollUntil.current) return;
    following.current = isNearBottom({
      contentOffset: { y },
      contentSize: { height: contentSizeHeight },
      layoutMeasurement: { height: layoutHeight },
    });
  };

  // The reader takes over: their next scroll events count again.
  const onDragJs = () => {
    ignoreScrollUntil.current = 0;
  };

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.set(event.contentOffset.y);
      scheduleOnRN(
        onScrollJs,
        event.contentOffset.y,
        event.contentSize.height,
        event.layoutMeasurement.height,
      );
    },
    onBeginDrag: () => {
      scheduleOnRN(onDragJs);
    },
  });

  // 0 = the large title is fully visible, 1 = it has collapsed into the bar.
  const largeTitleStyle = useAnimatedStyle(() => ({
    opacity: 1 - collapseProgress(scrollY.get(), titleHeight.get(), reduceMotion),
  }));
  const smallTitleStyle = useAnimatedStyle(() => {
    const progress = collapseProgress(scrollY.get(), titleHeight.get(), reduceMotion);
    return { opacity: progress, transform: [{ translateY: (1 - progress) * spacing.sm }] };
  });
  const assistantLabelStyle = useAnimatedStyle(() => ({
    opacity: 1 - collapseProgress(scrollY.get(), titleHeight.get(), reduceMotion),
  }));
  const dividerStyle = useAnimatedStyle(() => ({
    opacity: collapseProgress(scrollY.get(), titleHeight.get(), reduceMotion),
  }));

  const header = (
    <Animated.View
      onLayout={(event) => {
        titleHeightJs.current = event.nativeEvent.layout.height;
        titleHeight.set(event.nativeEvent.layout.height);
      }}
      style={[{ gap: spacing.sm, paddingBottom: spacing.lg }, largeTitleStyle]}
    >
      <Text accessibilityRole="header" style={[typography.title, { color: palette.title }]}>
        {t('chat.title')}
      </Text>
      <Text style={[typography.body, { color: palette.subtitle }]}>{t('chat.subtitle')}</Text>
    </Animated.View>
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
          gap: spacing.md,
          paddingTop: insets.top + spacing.sm,
          paddingHorizontal: spacing.page,
          paddingBottom: spacing.lg,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('buttons.back')}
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
        {/* Two things share this space and cross-fade: the "Assistant" label (large title showing) and the
            small title with its subtitle (large title collapsed). The small title is in the flow, so a
            larger font makes the bar taller instead of clipping it; the label sits at the end of the bar. */}
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Animated.View
            accessibilityElementsHidden={!collapsed}
            importantForAccessibility={collapsed ? 'auto' : 'no-hide-descendants'}
            style={smallTitleStyle}
          >
            <Text numberOfLines={1} style={[typography.bodyStrong, { color: palette.title }]}>
              {t('chat.title')}
            </Text>
            <Text numberOfLines={1} style={[typography.small, { color: palette.subtitle }]}>
              {t('chat.languages')}
            </Text>
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                end: 0,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
              },
              assistantLabelStyle,
            ]}
          >
            <View
              style={{
                width: spacing.sm,
                height: spacing.sm,
                borderRadius: radius.full,
                backgroundColor: palette.labelDot,
              }}
            />
            <Text style={[typography.bodyStrong, { color: palette.label }]}>
              {t('chat.assistant')}
            </Text>
          </Animated.View>
        </View>
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              start: 0,
              end: 0,
              bottom: 0,
              height: StyleSheet.hairlineWidth,
              backgroundColor: palette.barDivider,
            },
            dividerStyle,
          ]}
        />
      </View>

      <Animated.FlatList
        ref={list}
        data={messages}
        keyExtractor={(item) => item.id}
        extraData={[chat.needStates, chat.flagStates]}
        renderItem={({ item }) => (
          <MessageRow
            message={item}
            needState={chat.needStates[item.id]}
            onSaveNeed={chat.saveNeed}
            flagState={chat.flagStates[item.id]}
            onFlag={chat.flagAnswer}
          />
        )}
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
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, overflow: 'hidden' }}
        contentContainerStyle={{ paddingHorizontal: spacing.page, gap: spacing.md }}
      />

      <ChatInput onSend={chat.send} sending={sending} />
    </KeyboardAvoidingView>
  );
}
