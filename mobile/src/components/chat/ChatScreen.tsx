import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  I18nManager,
  KeyboardAvoidingView,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  isRtlText,
  MESSAGE_MAX,
  messageToSend,
  needsConfirmation,
  partnerName,
  quickReplies,
  readOnlyText,
  type ChatMessage,
} from '@/lib/chat';
import type { MenuAction } from '@/lib/chat-menu';
import { errorMessage } from '@/lib/error-messages';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { MessageList } from './MessageList';
import { MessageMenu } from './MessageMenu';
import { QuickReplies } from './QuickReplies';
import { ReplyBar } from './ReplyBar';
import { useChat } from './useChat';

const INPUT_MAX_HEIGHT = 120;

// The chat of one booking, for its client and its provider: the messages (newest at the bottom) and
// the input, or a banner when the booking no longer lets them write.
export function ChatScreen({ bookingId }: Readonly<{ bookingId: string }>) {
  const router = useRouter();
  const toast = useToast();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { colors, typography, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const chat = useChat(bookingId);
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  // The message of the menu is kept while the sheet closes, so its content does not vanish first.
  const [menu, setMenu] = useState<{ message: ChatMessage; confirming: boolean } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const partner = chat.booking ? partnerName(chat.booking, user?.role ?? 'CLIENT') : 'Discussion';
  const ready = messageToSend(draft) !== null && !chat.sending;
  const rtlDraft = isRtlText(draft);

  // True when it was sent. A failure is shown, except the closed chat: the banner says it.
  const sendText = async (text: string) => {
    const failed = await chat.send(text, replyingTo?.id);
    if (failed !== null && failed !== 'IGNORED' && failed !== 'CHAT_CLOSED') {
      toast.show(errorMessage(failed), 'error');
    }
    return failed === null;
  };

  // "C'est terminé" is not sent by a slip of the finger: the provider confirms first.
  const onQuickReply = (text: string) => {
    if (!needsConfirmation(text)) {
      void sendText(text);
      return;
    }
    Alert.alert(t('quickReplies.confirmTitle'), t('quickReplies.confirmMessage'), [
      { text: t('buttons.cancel'), style: 'cancel' },
      { text: t('quickReplies.confirmSend'), onPress: () => void sendText(text) },
    ]);
  };

  const onSend = async () => {
    if (await sendText(draft)) {
      setDraft('');
      setReplyingTo(null);
    }
  };

  const openMenu = (message: ChatMessage, confirming = false) => {
    setMenu({ message, confirming });
    setMenuOpen(true);
  };

  const copy = async (message: ChatMessage) => {
    try {
      await Clipboard.setStringAsync(message.text);
      toast.show(t('chat.copied'), 'success');
    } catch {
      toast.show(t('chat.copyFailed'), 'error');
    }
  };

  const onMenuAction = (action: MenuAction) => {
    if (!menu) return;
    if (action === 'delete') {
      setMenu({ ...menu, confirming: true });
      return;
    }
    setMenuOpen(false);
    if (action === 'reply') setReplyingTo(menu.message);
    else void copy(menu.message);
  };

  const onConfirmDelete = async () => {
    if (!menu) return;
    const { id } = menu.message;
    setMenuOpen(false);
    if (!(await chat.remove(id))) toast.show(t('chat.deleteFailed'), 'error');
    else if (replyingTo?.id === id) setReplyingTo(null);
  };

  const header = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.page,
        paddingBottom: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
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
        numberOfLines={1}
        style={[typography.heading, { color: colors.text, flex: 1 }]}
      >
        {partner}
      </Text>
    </View>
  );

  let conversation;
  if (chat.status === 'loading') {
    conversation = <LoadingState label="Chargement de la discussion" style={{ flex: 1 }} />;
  } else if (chat.status === 'error') {
    conversation = <ErrorState code={chat.errorCode} onRetry={chat.retry} style={{ flex: 1 }} />;
  } else if (chat.messages.length === 0) {
    conversation = (
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: spacing.page }}>
        <EmptyState
          icon="message-circle"
          title="Aucun message"
          message={chat.canSend ? 'Écrivez le premier message.' : undefined}
        />
      </View>
    );
  } else {
    conversation = (
      <MessageList
        messages={chat.messages}
        userId={user?.id ?? ''}
        partner={partner}
        lastSeen={chat.lastSeen}
        onReply={chat.canSend ? setReplyingTo : undefined}
        onMenu={openMenu}
        onCopy={(message) => void copy(message)}
        onDelete={(message) => openMenu(message, true)}
      />
    );
  }

  let footer = null;
  if (chat.status === 'ready' && chat.booking) {
    footer = chat.canSend ? (
      <View style={{ paddingBottom: insets.bottom + spacing.sm }}>
        <QuickReplies
          replies={quickReplies(user?.role ?? '')}
          disabled={chat.sending}
          onPick={onQuickReply}
        />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: spacing.sm,
            paddingHorizontal: spacing.page,
            paddingTop: spacing.sm,
          }}
        >
          <TextInput
            accessibilityLabel="Votre message"
            placeholder="Votre message"
            placeholderTextColor={colors.textMuted}
            value={draft}
            onChangeText={(text) => {
              setDraft(text);
              chat.notifyTyping(text);
            }}
            multiline
            maxLength={MESSAGE_MAX}
            style={[
              typography.body,
              {
                flex: 1,
                minHeight: minTouchTarget,
                // Android keeps a multiline input tall after its text is cleared: back to one line.
                height: draft === '' ? minTouchTarget : undefined,
                maxHeight: INPUT_MAX_HEIGHT,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                borderRadius: radius.dayChip,
                backgroundColor: colors.surface,
                color: colors.text,
                writingDirection: rtlDraft ? 'rtl' : 'ltr',
                textAlign: rtlDraft ? 'right' : 'left',
              },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Envoyer"
            accessibilityState={{ disabled: !ready, busy: chat.sending }}
            disabled={!ready}
            onPress={() => void onSend()}
            style={{
              width: minTouchTarget,
              height: minTouchTarget,
              borderRadius: radius.full,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: ready ? colors.accent : colors.surfaceAlt,
            }}
          >
            <Feather
              name="send"
              size={22}
              color={ready ? colors.onAccent : colors.textMuted}
              style={I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
            />
          </Pressable>
        </View>
      </View>
    ) : (
      <View
        accessibilityRole="alert"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          marginHorizontal: spacing.page,
          marginBottom: insets.bottom + spacing.sm,
          padding: spacing.lg,
          borderRadius: radius.dayChip,
          backgroundColor: colors.surfaceAlt,
        }}
      >
        <Feather name="lock" size={20} color={colors.text} />
        <Text style={[typography.small, { color: colors.text, flex: 1 }]}>
          {readOnlyText(chat.booking.status)}
        </Text>
      </View>
    );
  }

  return (
    <Screen
      scroll={false}
      padded={false}
      keyboardAvoiding={false}
      contentStyle={{ flex: 1, paddingBottom: 0 }}
    >
      {/* "padding" on Android too: with edge-to-edge the window does not shrink for the keyboard. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          {header}
          {conversation}
          {chat.canSend && chat.typing ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[
                typography.small,
                { color: colors.textMuted, paddingHorizontal: spacing.page },
              ]}
            >
              {t('chat.typing')}
            </Text>
          ) : null}
          {chat.canSend && replyingTo ? (
            <ReplyBar
              name={replyingTo.senderId === user?.id ? t('chat.you') : partner}
              text={replyingTo.text}
              onCancel={() => setReplyingTo(null)}
            />
          ) : null}
          {footer}
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
      <MessageMenu
        visible={menuOpen}
        text={menu?.message.text ?? ''}
        canReply={chat.canSend}
        confirming={menu?.confirming ?? false}
        onAction={onMenuAction}
        onConfirmDelete={() => void onConfirmDelete()}
        onClose={() => setMenuOpen(false)}
      />
    </Screen>
  );
}
