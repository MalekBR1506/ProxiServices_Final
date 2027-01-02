import AsyncStorage from '@react-native-async-storage/async-storage';

import { LANGUAGES, type AppLanguage } from './languages';

// The language the person chose in the picker, kept on the phone (AsyncStorage). It is only a
// preference, not a secret, so AsyncStorage is right (the login is in expo-secure-store).
export const LANGUAGE_KEY = 'proxiservice.language';

// A saved value is only trusted when it is exactly "fr", "ar" or "en": anything else (an old value, a
// damaged one, another type) is ignored, so the app falls back to the phone language, then French.
export function parseSavedLanguage(value: unknown): AppLanguage | null {
  return LANGUAGES.find((language) => language === value) ?? null;
}

// The saved language, or null when there is none, it is not valid, or the storage can not be read.
export async function readSavedLanguage(): Promise<AppLanguage | null> {
  try {
    return parseSavedLanguage(await AsyncStorage.getItem(LANGUAGE_KEY));
  } catch {
    return null;
  }
}

// Returns false when the choice could not be saved (the language still changes for this session).
export async function saveLanguage(language: AppLanguage): Promise<boolean> {
  try {
    await AsyncStorage.setItem(LANGUAGE_KEY, language);
    return true;
  } catch {
    return false;
  }
}
