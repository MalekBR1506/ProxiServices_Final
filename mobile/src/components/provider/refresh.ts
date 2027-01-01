import { liveTexts } from '@/i18n/live';

// Pull to refresh on the provider lists (profile and services): what happens to what is on screen
// when the reload fails. Without React, so it is tested in __tests__/provider-refresh.test.ts.

// The keys of the texts in the dictionaries (src/i18n/*.json). The components read them with the `t` of
// useTranslation() (textsWith); the hooks and the tests read refreshStrings, in the current language.
export const refreshKeys = {
  profileFailed: 'provider.profile.refreshFailed',
  servicesFailed: 'states.listRefreshFailed',
  emptyServicesTitle: 'provider.services.emptyTitle',
  emptyServicesMessage: 'provider.services.emptyMessage',
  emptyServicesAction: 'provider.services.add',
} as const;

export const refreshStrings = liveTexts(refreshKeys);

// The line shown above what stays on screen when a reload failed: what failed, then why.
export function refreshNotice(failed: string, reason: string): string {
  return `${failed} ${reason}`;
}

type Loadable = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' };

// What to do after a reload failed:
//  - something is on screen (`ready`): keep it, and give a notice to show above it;
//  - the error screen is showing: it shows the new message, no notice;
//  - still loading: nothing changes (a pull while the first load runs is ignored anyway).
export function afterRefreshFailure<S extends Loadable>(
  state: S,
  message: string,
): { state: S | { status: 'error'; message: string }; notice: string | null } {
  if (state.status === 'ready') return { state, notice: message };
  if (state.status === 'error') return { state: { status: 'error', message }, notice: null };
  return { state, notice: null };
}

// A pull is only taken when nothing is loading yet and no other reload is running.
export function canRefresh(status: Loadable['status'], refreshing: boolean): boolean {
  return status !== 'loading' && !refreshing;
}

// The add button above the list: only when the list has services. An empty list has its own button in
// the empty state.
export function showsTopAddButton(status: Loadable['status'], count: number): boolean {
  return status === 'ready' && count > 0;
}

// What a load that ran by itself (the tab got focus again, the month changed) leaves on screen when it
// fails: data that is already shown stays, anything else becomes the error with its message.
export function afterBackgroundFailure<S extends Loadable>(
  current: S,
  message: string,
): S | { status: 'error'; message: string } {
  return current.status === 'ready' ? current : { status: 'error', message };
}
