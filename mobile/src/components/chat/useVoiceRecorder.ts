import {
  AudioQuality,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  type RecordingOptions,
} from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  VOICE_BIT_RATE,
  VOICE_MAX_MS,
  VOICE_SAMPLE_RATE,
  voiceDurationMs,
  type VoiceClip,
} from '@/lib/voice';

// AAC in an .m4a file on both phones (the server only accepts MP4), mono, at a low bit rate: a minute
// is about 240 KB. The presets "LOW_QUALITY" would give a .3gp file on Android, so they are not used.
const OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: VOICE_SAMPLE_RATE,
  numberOfChannels: 1,
  bitRate: VOICE_BIT_RATE,
  ios: { ...RecordingPresets.HIGH_QUALITY.ios, audioQuality: AudioQuality.MEDIUM },
};

// 'idle': nothing. 'recording': the microphone is open. 'ready': a recording is waiting to be sent
// (it stopped by itself at one minute, or sending it failed and it can be tried again).
export type VoiceStatus = 'idle' | 'recording' | 'ready';
// Why nothing is recorded: 'denied' (microphone refused), 'short' (under a second), 'failed'.
export type VoiceProblem = 'denied' | 'short' | 'failed';

// Records a voice message. Only one recording at a time. The timer is the phone's own clock, and the
// recording stops by itself after VOICE_MAX_MS. Leaving the screen throws the recording away.
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(OPTIONS);
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [clip, setClip] = useState<VoiceClip | null>(null);
  const [problem, setProblem] = useState<VoiceProblem | null>(null);
  const clipRef = useRef<VoiceClip | null>(null);
  const startedAt = useRef(0);
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recording = useRef(false);
  const starting = useRef(false);

  const clearTimers = useCallback(() => {
    if (ticker.current !== null) clearInterval(ticker.current);
    if (limit.current !== null) clearTimeout(limit.current);
    ticker.current = null;
    limit.current = null;
  }, []);

  // The phone goes back to playing sounds on the speaker (on iPhone a session that allows recording
  // plays them on the earpiece).
  const closeSession = useCallback(
    () => setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {}),
    [],
  );

  const stop = useCallback(async (): Promise<VoiceClip | null> => {
    if (!recording.current) return clipRef.current;
    recording.current = false;
    clearTimers();
    const measured = Date.now() - startedAt.current;
    try {
      await recorder.stop();
    } catch {
      // Stopped already: the file is read below.
    }
    await closeSession();
    const uri = recorder.uri;
    const durationMs = voiceDurationMs(measured);
    if (!uri || durationMs === null) {
      setProblem(uri ? 'short' : 'failed');
      setStatus('idle');
      setElapsedMs(0);
      return null;
    }
    const next = { uri, durationMs };
    clipRef.current = next;
    setClip(next);
    setElapsedMs(durationMs);
    setStatus('ready');
    return next;
  }, [recorder, clearTimers, closeSession]);

  const start = useCallback(async () => {
    if (starting.current || recording.current || clipRef.current) return;
    starting.current = true;
    setProblem(null);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setProblem('denied');
        return;
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recording.current = true;
      startedAt.current = Date.now();
      setElapsedMs(0);
      setStatus('recording');
      ticker.current = setInterval(() => setElapsedMs(Date.now() - startedAt.current), 250);
      limit.current = setTimeout(() => void stop(), VOICE_MAX_MS);
    } catch {
      setProblem('failed');
      setStatus('idle');
      await closeSession();
    } finally {
      starting.current = false;
    }
  }, [recorder, stop, closeSession]);

  // Throws the recording away.
  const reset = useCallback(async () => {
    clearTimers();
    if (recording.current) {
      recording.current = false;
      try {
        await recorder.stop();
      } catch {
        // Nothing to stop.
      }
      await closeSession();
    }
    clipRef.current = null;
    setClip(null);
    setElapsedMs(0);
    setStatus('idle');
  }, [recorder, clearTimers, closeSession]);

  const clearProblem = useCallback(() => setProblem(null), []);

  useEffect(
    () => () => {
      clearTimers();
      if (recording.current) {
        recording.current = false;
        recorder.stop().catch(() => {});
      }
    },
    [recorder, clearTimers],
  );

  return { status, elapsedMs, clip, problem, start, stop, reset, clearProblem };
}
