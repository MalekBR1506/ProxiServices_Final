import type { AppLanguage } from './languages';

// Layout direction. Arabic is written right to left (RTL), French and English left to right (LTR).
// React Native only reads the direction when the app starts, so changing between an LTR and an RTL
// language needs the app to reload; changing between French and English does not.
//
// IMPORTANT, Expo Go: Expo Go resets the RTL setting whenever it opens a project (Expo docs,
// "Localization", "Dynamically overriding RTL settings": "This does not work in Expo Go"). So in Expo
// Go the texts switch to Arabic but the layout stays left to right. The code below is for a real build
// (a development build or a release): there `forceRTL` is kept across the reload.

export function isRtlLanguage(language: AppLanguage): boolean {
  return language === 'ar';
}

// Does going from `from` to `to` change the layout direction, so the app must reload?
// fr <-> en: no. fr or en -> ar: yes. ar -> fr or en: yes. The same language: no.
export function needsReload(from: AppLanguage, to: AppLanguage): boolean {
  return isRtlLanguage(from) !== isRtlLanguage(to);
}

// What the code needs from React Native and Expo, so it can be tested without a phone.
export type DirectionDeps = {
  i18nManager: { allowRTL: (allow: boolean) => void; forceRTL: (force: boolean) => void };
  // expo's `reloadAppAsync`. It rejects when the app can not be reloaded.
  reload: () => Promise<void>;
};

// Sets the direction of `to` and reloads. Call it only after the person confirmed, and after the
// language was saved. Resolves:
//  - 'reloading':       the reload was requested (the app restarts a moment later)
//  - 'restart-needed':  the reload is not available: the screen asks the person to restart the app
export async function applyDirectionAndReload(
  to: AppLanguage,
  { i18nManager, reload }: DirectionDeps,
): Promise<'reloading' | 'restart-needed'> {
  try {
    i18nManager.allowRTL(true);
    i18nManager.forceRTL(isRtlLanguage(to));
    await reload();
    return 'reloading';
  } catch {
    return 'restart-needed';
  }
}
