import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme';

// Temporary screen that shows the theme (fonts, sand background, light and dark).
// Replaced by the real screens when the navigation is added (M4 step 2).
export default function Index() {
  const { colors, typography, spacing } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingTop: insets.top + spacing.xl,
        paddingBottom: insets.bottom + spacing.xl,
        paddingHorizontal: spacing.page,
        gap: spacing.md,
      }}
    >
      <Text style={[typography.logo, { color: colors.primary }]}>ProxiService</Text>
      <Text style={[typography.title, { color: colors.text }]}>Le bon artisan, au bon moment.</Text>
      <Text style={[typography.body, { color: colors.textMuted }]}>
        Manrope 500: texte courant sur fond sable.
      </Text>
      <Text style={[typography.bodyStrong, { color: colors.text }]}>
        Manrope 700: texte important.
      </Text>
      <Text style={[typography.heading, { color: colors.text }]}>
        Bricolage 600: titre de section
      </Text>
      <Text style={[typography.quote, { color: colors.text }]}>
        Bricolage 400: citation d&apos;un client.
      </Text>
      <Text style={[typography.number, { color: colors.accentText }]}>4,9</Text>
    </View>
  );
}
