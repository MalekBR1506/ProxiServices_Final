import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

// The appearance setting of the Profil (client) and Compte (provider) tabs: Système, Clair or Sombre.
//  - 'system' follows the phone: when the phone changes between light and dark, the app follows.
//  - 'light' and 'dark' force that look, whatever the phone says.
// The choice is applied with Appearance.setColorScheme, so useTheme() (useColorScheme), the status
// bar (StatusBar style="auto") and the native alerts all follow it without any other code.
// It is saved on the phone (the same expo-secure-store as the login, no new package) and applied again
// when the app starts, before the first screen is shown.

export type AppearanceChoice = 'system' | 'light' | 'dark';

export const APPEARANCE_KEY = 'proxiservice.appearance';
export const APPEARANCE_CHOICES: readonly AppearanceChoice[] = ['system', 'light', 'dark'];

export function isAppearanceChoice(value: unknown): value is AppearanceChoice {
  return value === 'system' || value === 'light' || value === 'dark';
}

// 'auto' removes the override: the app follows the phone again.
export function toColorScheme(choice: AppearanceChoice): 'light' | 'dark' | 'auto' {
  return choice === 'system' ? 'auto' : choice;
}

let current: AppearanceChoice = 'system';
const listeners = new Set<() => void>();

function setCurrent(choice: AppearanceChoice) {
  Appearance.setColorScheme(toColorScheme(choice));
  if (choice === current) return;
  current = choice;
  listeners.forEach((listener) => listener());
}

// Reads the saved choice and applies it. A missing, damaged or unreadable value means 'system'.
// Called once when the app starts; never throws.
export async function loadAppearance(): Promise<AppearanceChoice> {
  let choice: AppearanceChoice = 'system';
  try {
    const stored = await SecureStore.getItemAsync(APPEARANCE_KEY);
    if (isAppearanceChoice(stored)) choice = stored;
  } catch {
    choice = 'system';
  }
  setCurrent(choice);
  return choice;
}

// Applies the choice at once, then saves it. If the phone can not save it the app still shows the
// choice until it is closed.
export async function setAppearance(choice: AppearanceChoice): Promise<void> {
  setCurrent(choice);
  try {
    await SecureStore.setItemAsync(APPEARANCE_KEY, choice);
  } catch {
    // Not saved: the choice is lost at the next start, nothing else breaks.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return current;
}

// The current choice, and the function that changes it. Every screen that shows it stays in step.
export function useAppearance(): readonly [AppearanceChoice, (choice: AppearanceChoice) => void] {
  const choice = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return [choice, setAppearance] as const;
}
