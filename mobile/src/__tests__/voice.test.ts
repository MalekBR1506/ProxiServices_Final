import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import { isVoiceMessage } from '@/lib/chat';

import {
  claimPlayback,
  formatDuration,
  playbackRatio,
  releasePlayback,
  VOICE_MAX_MS,
  voiceDurationMs,
  voiceErrorKey,
  voiceForm,
} from '@/lib/voice';

// The native module is not there in Jest: a File only remembers its uri.
jest.mock('expo-file-system', () => ({
  File: function File(this: { uri: string }, uri: string) {
    this.uri = uri;
  },
}));

describe('formatDuration', () => {
  it('writes minutes and seconds', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(7_400)).toBe('0:07');
    expect(formatDuration(12_600)).toBe('0:13');
    expect(formatDuration(60_000)).toBe('1:00');
  });

  it('never goes below zero', () => {
    expect(formatDuration(-5)).toBe('0:00');
  });
});

describe('voiceDurationMs', () => {
  it('refuses a recording shorter than a second', () => {
    expect(voiceDurationMs(0)).toBeNull();
    expect(voiceDurationMs(999)).toBeNull();
    expect(voiceDurationMs(Number.NaN)).toBeNull();
  });

  it('rounds to whole milliseconds and caps at one minute', () => {
    expect(voiceDurationMs(1000)).toBe(1000);
    expect(voiceDurationMs(4321.6)).toBe(4322);
    expect(voiceDurationMs(60_450)).toBe(VOICE_MAX_MS);
  });
});

describe('voiceForm', () => {
  it('holds the sound and its length', () => {
    const form = voiceForm({ uri: 'file:///cache/a.m4a', durationMs: 5000 });
    expect(form.get('durationMs')).toBe('5000');
    expect(form.has('audio')).toBe(true);
  });

  it('sends the sound as an expo-file-system File (Expo SDK 58 refuses { uri, name, type })', () => {
    const append = jest.spyOn(FormData.prototype, 'append');
    voiceForm({ uri: 'file:///cache/a.m4a', durationMs: 5000 });
    const [field, file] = append.mock.calls[0] as unknown as [string, { uri: string }];
    expect(field).toBe('audio');
    expect(file.uri).toBe('file:///cache/a.m4a');
    expect(file).not.toHaveProperty('name');
    append.mockRestore();
  });
});

describe('voiceErrorKey', () => {
  it('chooses the message from the code of the server', () => {
    expect(voiceErrorKey('FILE_TOO_LARGE')).toBe('voice.tooLarge');
    expect(voiceErrorKey('UNSUPPORTED_FILE_TYPE')).toBe('voice.badType');
    // Without network it is still the voice message that failed (not the general network text).
    expect(voiceErrorKey('NETWORK_ERROR')).toBe('voice.failed');
    expect(voiceErrorKey('REQUEST_FAILED')).toBe('voice.failed');
    expect(voiceErrorKey('UNKNOWN')).toBe('voice.failed');
  });
});

describe('playbackRatio', () => {
  it('is the part that was played', () => {
    expect(playbackRatio(3, 12, 12_000)).toBe(0.25);
  });

  it('uses the length of the message until the sound is loaded', () => {
    expect(playbackRatio(3, 0, 12_000)).toBe(0.25);
  });

  it('stays between 0 and 1', () => {
    expect(playbackRatio(20, 12, null)).toBe(1);
    expect(playbackRatio(0, 12, null)).toBe(0);
    expect(playbackRatio(3, 0, null)).toBe(0);
    expect(playbackRatio(-1, 12, null)).toBe(0);
  });
});

describe('one message plays at a time', () => {
  it('stops the previous one when another starts', () => {
    const first = jest.fn();
    const second = jest.fn();
    claimPlayback(first);
    claimPlayback(second);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    releasePlayback(second);
    claimPlayback(first);
    expect(second).not.toHaveBeenCalled();
    releasePlayback(first);
  });
});

describe('edge cases', () => {
  it('rounds the timer to the nearest second', () => {
    expect(formatDuration(59_499)).toBe('0:59');
    expect(formatDuration(59_500)).toBe('1:00');
  });

  it('recognises a voice message from its sound', () => {
    expect(isVoiceMessage({ audioUrl: 'https://x/a.m4a' })).toBe(true);
    expect(isVoiceMessage({ audioUrl: null })).toBe(false);
  });

  it('sends the length as text, as a form does', () => {
    expect(voiceForm({ uri: 'file:///a.m4a', durationMs: VOICE_MAX_MS }).get('durationMs')).toBe(
      '60000',
    );
  });
});

describe('the voice dictionary', () => {
  it('has the same keys in French, English and Arabic, none empty', () => {
    const keys = Object.keys(fr.voice).sort();
    expect(Object.keys(en.voice).sort()).toEqual(keys);
    expect(Object.keys(ar.voice).sort()).toEqual(keys);
    for (const dictionary of [fr.voice, en.voice, ar.voice]) {
      for (const value of Object.values(dictionary)) expect(value.trim()).not.toBe('');
    }
  });

  it('has a text for every error the server can answer', () => {
    for (const code of ['FILE_TOO_LARGE', 'UNSUPPORTED_FILE_TYPE', 'UNKNOWN']) {
      const key = voiceErrorKey(code).replace('voice.', '') as keyof typeof fr.voice;
      expect(fr.voice[key]).toBeDefined();
    }
  });
});
