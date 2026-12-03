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
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/lib/auth';
import { fontFamilies, useTheme } from '@/lib/theme';

// Keep the splash screen until the fonts are loaded.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { colors } = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    [fontFamilies.bricolage400]: BricolageGrotesque_400Regular,
    [fontFamilies.bricolage600]: BricolageGrotesque_600SemiBold,
    [fontFamilies.bricolage800]: BricolageGrotesque_800ExtraBold,
    [fontFamilies.manrope500]: Manrope_500Medium,
    [fontFamilies.manrope600]: Manrope_600SemiBold,
    [fontFamilies.manrope700]: Manrope_700Bold,
    [fontFamilies.manrope800]: Manrope_800ExtraBold,
  });
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // If the fonts fail to load, the app still opens with the system font instead of staying on the splash.
  if (!ready) return null;

  return (
    <ToastProvider>
      <AuthProvider>
        <StatusBar style="auto" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
      </AuthProvider>
    </ToastProvider>
  );
}
