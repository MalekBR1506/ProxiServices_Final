import Feather from '@expo/vector-icons/Feather';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import type { ChatMessage } from '@/lib/chat';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { claimPlayback, formatDuration, playbackRatio, releasePlayback } from '@/lib/voice';

const LOAD_TIMEOUT_MS = 10_000;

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

  // "asked": the person pressed play and the sound is not ready yet. "failed": it could not be played.
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);

  const stop = useCallback(() => player.pause(), [player]);
  useEffect(() => () => releasePlayback(stop), [stop]);

  // Played to the end: the bar goes back to 0 and the next press starts from the beginning.
  const finished = status.didJustFinish;
  useEffect(() => {
    if (finished) void player.seekTo(0);
  }, [finished, player]);

  // A sound that is still not loaded 10 seconds after the press is a failure (a bad link, no network):
  // the button must not look healthy for ever.
  const waiting = asked && !status.isLoaded && !failed;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setFailed(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  const playing = status.playing;
  const ratio = finished ? 0 : playbackRatio(status.currentTime, status.duration, message.audioMs);
  const length = formatDuration(
    playing || ratio > 0 ? status.currentTime * 1000 : (message.audioMs ?? 0),
  );

  const toggle = async () => {
    if (playing) {
      player.pause();
      return;
    }
    setFailed(false);
    setAsked(true);
    claimPlayback(stop);
    try {
      // Before play(): on iOS the silent switch mutes the sound until the audio mode is set.
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      player.play();
    } catch {
      setFailed(true);
    }
  };

  const ink = mine ? colors.onPrimary : colors.text;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minWidth: 210 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={t(playing ? 'voice.pauseHint' : 'voice.playHint')}
        accessibilityState={{ selected: playing, busy: waiting }}
        onPress={() => void toggle()}
        style={({ pressed }) => ({
          opacity: pressed ? 0.7 : 1,
          width: minTouchTarget,
          height: minTouchTarget,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: mine ? colors.onPrimary : colors.primary,
        })}
      >
        {waiting ? (
          <ActivityIndicator color={mine ? colors.primary : colors.onPrimary} />
        ) : (
          <Feather
            name={failed ? 'alert-circle' : playing ? 'pause' : 'play'}
            size={22}
            color={mine ? colors.primary : colors.onPrimary}
          />
        )}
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
        {failed ? (
          <Text
            accessibilityRole="alert"
            style={[typography.tiny, { color: mine ? colors.onPrimary : colors.error }]}
          >
            {t('voice.playFailed')}
          </Text>
        ) : (
          <Text style={[typography.tiny, { color: ink }]}>{length}</Text>
        )}
      </View>
    </View>
  );
}

const absolute = { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 } as const;
