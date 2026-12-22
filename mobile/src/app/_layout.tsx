import {
  BricolageGrotesque_400Regular,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';

import { useLanguageReady } from '@/i18n/useLanguageReady';
import { useFavouritesSync } from '@/components/favourites/useFavourite';
import { OfflineBanner, ToastProvider } from '@/components/ui';
import { loadAppearance } from '@/lib/appearance';
import { AuthProvider, useAuth } from '@/lib/auth';
import { canOpenGroup, homeHref } from '@/lib/auth-routes';
import { applyDevRtl } from '@/lib/locale';
import { initSentry } from '@/lib/sentry';
import { fontFamilies, useTheme } from '@/lib/theme';

// A crash in the root layout or a screen outside the groups shows ErrorState instead of a white screen.
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';

// Error reporting (EXPO_PUBLIC_SENTRY_DSN): off when the DSN is empty.
initSentry();

// Dev-only language override (EXPO_PUBLIC_DEV_LOCALE): set the text direction before the first render.
applyDevRtl();

// Keep the splash screen until the fonts are loaded and the phone has read the saved login.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [fontFamilies.bricolage400]: BricolageGrotesque_400Regular,
    [fontFamilies.bricolage600]: BricolageGrotesque_600SemiBold,
    [fontFamilies.bricolage800]: BricolageGrotesque_800ExtraBold,
    [fontFamilies.manrope500]: Manrope_500Medium,
    [fontFamilies.manrope600]: Manrope_600SemiBold,
    [fontFamilies.manrope700]: Manrope_700Bold,
    [fontFamilies.manrope800]: Manrope_800ExtraBold,
  });
  const [appearanceLoaded, setAppearanceLoaded] = useState(false);
  // The saved language is applied before the first screen, so there is no flash of the wrong language.
  const languageReady = useLanguageReady();
  const ready = (fontsLoaded || fontError !== null) && appearanceLoaded && languageReady;

  // The saved Système / Clair / Sombre choice is applied before the first screen, so the app never
  // flashes the wrong theme. A missing or unreadable choice means Système.
  useEffect(() => {
    loadAppearance().then(() => setAppearanceLoaded(true));
  }, []);

  // If the fonts fail to load, the app still opens with the system font instead of staying on the splash.
  if (!ready) return null;

  return (
    <ToastProvider>
      <AuthProvider>
        <ThemedStatusBar />
        <OfflineBanner>
          <RootNavigator />
        </OfflineBanner>
      </AuthProvider>
    </ToastProvider>
  );
}

// Light icons on the dark theme, dark icons on the light theme. It follows the theme itself, which
// follows the Système / Clair / Sombre choice (lib/appearance.ts), not only the phone setting.
function ThemedStatusBar() {
  const { isDark } = useTheme();
  return <StatusBar style={isDark ? 'light' : 'dark'} />;
}

// Who may open what (lib/auth-routes.ts). Expo Router only opens a screen when its guard is true,
// including from a deep link or by typing a path: a client can not open the provider tabs. When the
// user logs in or out, or their role changes, the app leaves the groups that are now closed.
//  - (auth): logged out.   - (client) / (provider) / (admin) / (admin-screens): that role only.
//  - (app): every other screen, any logged-in user. A new screen goes in (app)/, never at the root.
function RootNavigator() {
  const { colors } = useTheme();
  const { user, loading } = useAuth();
  // The favourites of a client are loaded once after the login, and forgotten at the logout.
  useFavouritesSync();
  const router = useRouter();
  const userKey = user === null ? 'none' : `${user.id}:${user.role}`;
  const lastUserKey = useRef<string | null>(null);

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // After a login, a logout or a change of role the groups open and close at once. Expo Router 58.1 does
  // not choose a screen on its own then (it showed an empty screen after a logout), so go to the right
  // home explicitly. The first value after the app starts is skipped: the index route handles it.
  useEffect(() => {
    if (loading) return;
    if (lastUserKey.current === null) {
      lastUserKey.current = userKey;
      return;
    }
    if (lastUserKey.current === userKey) return;
    lastUserKey.current = userKey;
    router.replace(homeHref(user));
  }, [loading, userKey, user, router]);

  // The splash screen is still showing: the saved login is being read (a few milliseconds).
  if (loading) return null;

  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    >
      <Stack.Protected guard={canOpenGroup(user, 'auth')} redirectTo="index">
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={canOpenGroup(user, 'client')} redirectTo="index">
        <Stack.Screen name="(client)" />
      </Stack.Protected>
      <Stack.Protected guard={canOpenGroup(user, 'provider')} redirectTo="index">
        <Stack.Screen name="(provider)" />
      </Stack.Protected>
      <Stack.Protected guard={canOpenGroup(user, 'admin')} redirectTo="index">
        <Stack.Screen name="(admin)" />
      </Stack.Protected>
      <Stack.Protected guard={canOpenGroup(user, 'admin-screens')} redirectTo="index">
        <Stack.Screen name="(admin-screens)" />
      </Stack.Protected>
      <Stack.Protected guard={canOpenGroup(user, 'app')} redirectTo="index">
        <Stack.Screen name="(app)" />
      </Stack.Protected>
    </Stack>
  );
}
