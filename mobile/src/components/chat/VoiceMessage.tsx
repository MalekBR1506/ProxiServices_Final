import Feather from '@expo/vector-icons/Feather';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import type { ChatMessage } from '@/lib/chat';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { claimPlayback, formatDuration, playbackRatio, releasePlayback } from '@/lib/voice';

// The content of the bubble of a voice message: a play/pause button, a progress bar and the length.
// Only one message plays at a time. The bar is never mirrored in Arabic: it is a media control.
export function VoiceMessage({
  message,
  mine,
  label,
}: Readonly<{ message: ChatMessage; mine: boolean; label: string }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const player = useAudioPlayer(message.audioUrl);
  const status = useAudioPlayerStatus(player);

  const stop = useCallback(() => player.pause(), [player]);
  useEffect(() => () => releasePlayback(stop), [stop]);

  const playing = status.playing;
  const ratio = playbackRatio(status.currentTime, status.duration, message.audioMs);
  const length = formatDuration(
    playing || ratio > 0 ? status.currentTime * 1000 : (message.audioMs ?? 0),
  );

  const toggle = () => {
    if (playing) {
      player.pause();
      return;
    }
    claimPlayback(stop);
    void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
    // Played to the end: start again from the beginning.
    if (
      status.didJustFinish ||
      (status.duration > 0 && status.currentTime >= status.duration - 0.1)
    ) {
      void player.seekTo(0);
    }
    player.play();
  };

  const ink = mine ? colors.onPrimary : colors.text;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minWidth: 210 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={t(playing ? 'voice.pauseHint' : 'voice.playHint')}
        accessibilityState={{ selected: playing }}
        onPress={toggle}
        style={{
          width: minTouchTarget,
          height: minTouchTarget,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: mine ? colors.onPrimary : colors.primary,
        }}
      >
        <Feather
          name={playing ? 'pause' : 'play'}
          size={22}
          color={mine ? colors.primary : colors.onPrimary}
        />
      </Pressable>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View
          importantForAccessibility="no-hide-descendants"
          style={{
            direction: 'ltr',
            height: 4,
            borderRadius: radius.full,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              ...absolute,
              backgroundColor: mine ? colors.onPrimary : colors.line,
              opacity: mine ? 0.35 : 1,
            }}
          />
          <View
            style={{
              height: 4,
              width: `${Math.round(ratio * 100)}%`,
              backgroundColor: mine ? colors.onPrimary : colors.primary,
            }}
          />
        </View>
        <Text style={[typography.tiny, { color: ink }]}>{length}</Text>
      </View>
    </View>
  );
}

const absolute = { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 } as const;
