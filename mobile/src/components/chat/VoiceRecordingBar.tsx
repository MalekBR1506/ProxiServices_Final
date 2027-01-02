import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Text, View } from 'react-native';

import { minTouchTarget, useTheme } from '@/lib/theme';
import { formatDuration, VOICE_MAX_MS } from '@/lib/voice';

import type { VoiceStatus } from './useVoiceRecorder';

// Replaces the text input while a voice message is recorded: cancel, the timer, send.
export function VoiceRecordingBar({
  status,
  elapsedMs,
  sending,
  onCancel,
  onSend,
}: Readonly<{
  status: Exclude<VoiceStatus, 'idle'>;
  elapsedMs: number;
  sending: boolean;
  onCancel: () => void;
  onSend: () => void;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const time = formatDuration(elapsedMs);
  const limit = status === 'ready' && elapsedMs >= VOICE_MAX_MS - 500;

  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('voice.cancel')}
        disabled={sending}
        onPress={onCancel}
        style={{
          width: minTouchTarget,
          height: minTouchTarget,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surfaceAlt,
        }}
      >
        <Feather name="trash-2" size={22} color={colors.text} />
      </Pressable>
      <View
        accessible
        accessibilityRole="timer"
        accessibilityLabel={t('voice.recording', { time })}
        style={{
          flex: 1,
          minHeight: minTouchTarget,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          borderRadius: radius.dayChip,
          backgroundColor: colors.surface,
        }}
      >
        <Feather
          name={status === 'recording' ? 'mic' : 'check-circle'}
          size={20}
          color={status === 'recording' ? colors.error : colors.text}
        />
        <Text style={[typography.body, { color: colors.text }]}>{time}</Text>
        {limit ? (
          <Text style={[typography.tiny, { color: colors.textMuted, flex: 1 }]}>
            {t('voice.limitReached')}
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('voice.send')}
        accessibilityState={{ disabled: sending, busy: sending }}
        disabled={sending}
        onPress={onSend}
        style={{
          width: minTouchTarget,
          height: minTouchTarget,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: sending ? colors.surfaceAlt : colors.accent,
        }}
      >
        <Feather name="send" size={22} color={sending ? colors.textMuted : colors.onAccent} />
      </Pressable>
    </View>
  );
}

// Shown above the input when the microphone is refused or a recording did not work.
export function VoiceNotice({
  message,
  settings,
  onClose,
}: Readonly<{ message: string; settings: boolean; onClose: () => void }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        marginHorizontal: spacing.page,
        marginBottom: spacing.sm,
        padding: spacing.lg,
        borderRadius: radius.dayChip,
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <Feather name="alert-circle" size={20} color={colors.error} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={[typography.small, { color: colors.error }]}>{message}</Text>
        {settings ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t('voice.openSettings')}
            onPress={() => void Linking.openSettings()}
            style={{ minHeight: minTouchTarget, justifyContent: 'center' }}
          >
            <Text style={[typography.small, { color: colors.accentText }]}>
              {t('voice.openSettings')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('voice.close')}
        onPress={onClose}
        style={{
          width: minTouchTarget,
          height: minTouchTarget,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Feather name="x" size={20} color={colors.text} />
      </Pressable>
    </View>
  );
}
