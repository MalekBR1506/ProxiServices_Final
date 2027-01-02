import { api } from './api';

// "Disponible / En pause" of the logged-in provider (docs/api-contract.md, "Provider pause"). Pure
// helpers and the three calls; the switch is components/provider/PauseSwitch.tsx. Tested in
// __tests__/pause.test.ts.

// What the server answers. `until` is the end of the pause (ISO date), or null when there is none
// (available, or paused "until I come back").
export type PauseState = { paused: boolean; until: string | null };

export const AVAILABLE: PauseState = { paused: false, until: null };

// The end dates the provider can choose, without a date picker.
export const PAUSE_PRESETS = ['tomorrow', 'threeDays', 'week', 'untilBack'] as const;
export type PausePreset = (typeof PAUSE_PRESETS)[number];

// How many days each preset lasts. "untilBack" has no end date.
const PRESET_DAYS: Record<Exclude<PausePreset, 'untilBack'>, number> = {
  tomorrow: 1,
  threeDays: 3,
  week: 7,
};

// The end of the pause for a preset, as the ISO date to send: the end of the day (midnight on the
// phone) 1, 3 or 7 days after `now`, so "Jusqu'à demain" lasts the whole of tomorrow. null for
// "Jusqu'à mon retour": the pause lasts until the provider switches back.
export function pauseUntil(preset: PausePreset, now: Date): string | null {
  if (preset === 'untilBack') return null;
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + PRESET_DAYS[preset] + 1);
  return end.toISOString();
}

// The last day of a pause, to show "En pause jusqu'au 23 déc." with the 23rd included: a pause that
// ends at midnight belongs to the day before.
export function lastPausedDay(until: string): string {
  const end = new Date(until).getTime();
  return Number.isNaN(end) ? until : new Date(end - 1).toISOString();
}

// The state a client of the app shows: a pause whose end date has passed is over (the server says so
// too, this only keeps a screen that stayed open right).
export function isPausedNow(state: PauseState, now: Date): boolean {
  if (!state.paused) return false;
  if (state.until === null) return true;
  const end = new Date(state.until).getTime();
  return Number.isNaN(end) || end > now.getTime();
}

// The dictionary key of the line under the switch, and its values.
export function pauseStatusText(
  state: PauseState,
  now: Date,
):
  | { key: 'pause.availableHint' }
  | { key: 'pause.pausedUntilBack' }
  | {
      key: 'pause.pausedUntil';
      until: string;
    } {
  if (!isPausedNow(state, now)) return { key: 'pause.availableHint' };
  if (state.until === null) return { key: 'pause.pausedUntilBack' };
  return { key: 'pause.pausedUntil', until: state.until };
}

type PauseAnswer = { pause: PauseState };

export async function fetchPause(signal?: AbortSignal): Promise<PauseState> {
  return (await api.get<PauseAnswer>('/api/provider/pause', { signal })).pause;
}

// Pauses until `until` (ISO date), or "until I come back" when it is null.
export async function startPause(until: string | null): Promise<PauseState> {
  return (await api.put<PauseAnswer>('/api/provider/pause', { until })).pause;
}

export async function endPause(): Promise<PauseState> {
  return (await api.delete<PauseAnswer>('/api/provider/pause')).pause;
}
