import i18n from '@/i18n';
import { liveTexts } from '@/i18n/live';

// The texts of the "delete my account" screen. They live in the dictionaries (src/i18n/*.json, group
// "account.delete"). A component reads them with the `t` of useTranslation(), as
// textsWith(t, deleteKeys), so it shows the new language after a change. The code outside React
// (the request, the tests) reads deleteStrings, which looks up the current language each time.

export const deleteKeys = {
  row: 'account.delete.title',
  title: 'account.delete.title',
  back: 'buttons.back',
  warning: 'account.delete.warning',
  erasedTitle: 'account.delete.erasedTitle',
  keptTitle: 'account.delete.keptTitle',
  alsoTitle: 'account.delete.alsoTitle',
  passwordLabel: 'auth.passwordLabel',
  passwordHelp: 'account.delete.passwordHelp',
  passwordPlaceholder: 'auth.loginPasswordPlaceholder',
  showPassword: 'auth.showPassword',
  hidePassword: 'auth.hidePassword',
  passwordRequired: 'account.delete.passwordRequired',
  passwordWrong: 'account.delete.passwordWrong',
  submit: 'account.delete.title',
  confirmTitle: 'account.delete.confirmTitle',
  confirmText: 'account.delete.confirmText',
  confirmSubmit: 'account.delete.confirmSubmit',
  cancel: 'buttons.cancel',
  close: 'buttons.close',
  done: 'account.delete.done',
  forbidden: 'account.delete.forbidden',
} as const;

// The keys of the three lists of the screen, one line each.
export const deleteListKeys = {
  erased: [
    'account.delete.erasedIdentity',
    'account.delete.erasedBio',
    'account.delete.erasedChatbot',
    'account.delete.erasedNotifications',
  ],
  kept: ['account.delete.keptBookings'],
  also: ['account.delete.alsoUpcoming', 'account.delete.alsoSearch', 'account.delete.alsoLogin'],
} as const;

const texts = liveTexts(deleteKeys);

const lines = (keys: readonly string[]): readonly string[] => keys.map((key) => i18n.t(key));

export const deleteStrings = Object.defineProperties(texts, {
  erased: { enumerable: true, get: () => lines(deleteListKeys.erased) },
  kept: { enumerable: true, get: () => lines(deleteListKeys.kept) },
  also: { enumerable: true, get: () => lines(deleteListKeys.also) },
}) as typeof texts &
  Readonly<{ erased: readonly string[]; kept: readonly string[]; also: readonly string[] }>;
