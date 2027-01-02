import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  FlatList,
  I18nManager,
  KeyboardAvoidingView,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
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
} from '@/lib/chat';
import { errorMessage } from '@/lib/error-messages';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { voiceErrorKey } from '@/lib/voice';

import { MessageBubble } from './MessageBubble';
import { QuickReplies } from './QuickReplies';
import { useChat } from './useChat';
import { useVoiceRecorder } from './useVoiceRecorder';
import { VoiceNotice, VoiceRecordingBar } from './VoiceRecordingBar';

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
  const voice = useVoiceRecorder();
  const [draft, setDraft] = useState('');
  // The reference of the times of the bubbles: one value per render, the same for every one.
  const now = new Date();

  const partner = chat.booking
    ? partnerName(chat.booking, user?.role ?? 'CLIENT')
    : t('chatScreen.title');
  const ready = messageToSend(draft) !== null && !chat.sending;
  const rtlDraft = isRtlText(draft);

  // True when it was sent. A failure is shown, except the closed chat: the banner says it.
  const sendText = async (text: string) => {
    const failed = await chat.send(text);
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
    if (await sendText(draft)) setDraft('');
  };

  // Stops the recording if it is still running, sends it, and keeps it when the sending failed so the
  // user can try again.
  const onSendVoice = async () => {
    const clip = await voice.stop();
    if (!clip) return;
    const failed = await chat.sendVoice(clip);
    if (failed === null || failed === 'CHAT_CLOSED') await voice.reset();
    else if (failed !== 'IGNORED') toast.show(t(voiceErrorKey(failed)), 'error');
  };

  const voiceNotice =
    voice.problem === null
      ? null
      : {
          denied: 'voice.denied',
          short: 'voice.tooShort',
          failed: 'voice.recordFailed',
        }[voice.problem];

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
          title={t('chatScreen.emptyTitle')}
          message={chat.canSend ? t('chatScreen.emptyText') : undefined}
        />
      </View>
    );
  } else {
    conversation = (
      // Inverted: the list opens on the newest message and stays there when one is added.
      <FlatList
        inverted
        data={[...chat.messages].reverse()}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <MessageBubble
            message={item}
            mine={item.senderId === user?.id}
            partner={partner}
            now={now}
          />
        )}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.page, gap: spacing.sm }}
      />
    );
  }

  let footer = null;
  if (chat.status === 'ready' && chat.booking) {
    footer = chat.canSend ? (
      <View style={{ paddingBottom: insets.bottom + spacing.sm }}>
        {voiceNotice ? (
          <VoiceNotice
            message={t(voiceNotice)}
            settings={voice.problem === 'denied'}
            onClose={voice.clearProblem}
          />
        ) : null}
        {voice.status === 'idle' ? (
          <QuickReplies
            replies={quickReplies(user?.role ?? '')}
            disabled={chat.sending}
            onPick={onQuickReply}
          />
        ) : null}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: spacing.sm,
            paddingHorizontal: spacing.page,
            paddingTop: spacing.sm,
          }}
        >
          {voice.status === 'idle' ? (
            <>
              <TextInput
                accessibilityLabel={t('chatScreen.placeholder')}
                placeholder={t('chatScreen.placeholder')}
                placeholderTextColor={colors.textMuted}
                value={draft}
                onChangeText={setDraft}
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
                accessibilityLabel={t('voice.record')}
                disabled={chat.sending}
                onPress={() => void voice.start()}
                style={{
                  width: minTouchTarget,
                  height: minTouchTarget,
                  borderRadius: radius.full,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.surfaceAlt,
                }}
              >
                <Feather name="mic" size={22} color={colors.text} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('chatScreen.send')}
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
            </>
          ) : (
            <VoiceRecordingBar
              status={voice.status}
              elapsedMs={voice.elapsedMs}
              sending={chat.sending}
              onCancel={() => void voice.reset()}
              onSend={() => void onSendVoice()}
            />
          )}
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
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {header}
        {conversation}
        {footer}
      </KeyboardAvoidingView>
    </Screen>
  );
}
