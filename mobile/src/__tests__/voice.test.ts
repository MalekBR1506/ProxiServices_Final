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
});

describe('voiceErrorKey', () => {
  it('chooses the message from the code of the server', () => {
    expect(voiceErrorKey('FILE_TOO_LARGE')).toBe('voice.tooLarge');
    expect(voiceErrorKey('UNSUPPORTED_FILE_TYPE')).toBe('voice.badType');
    expect(voiceErrorKey('NETWORK_ERROR')).toBe('errors.network');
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
