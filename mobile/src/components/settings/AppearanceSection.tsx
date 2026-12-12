import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Card, SegmentedControl } from '@/components/ui';
import { useAppearance, type AppearanceChoice } from '@/lib/appearance';
import { useTheme } from '@/lib/theme';

// French texts. There is no i18n setup yet (mobile/src/i18n/ is planned): each entry becomes a key in
// fr.json, ar.json, en.json when it lands.
export const appearanceStrings = {
  title: 'Apparence',
  hint: 'Système suit le réglage de votre téléphone.',
  system: 'Système',
  light: 'Clair',
  dark: 'Sombre',
} as const;

const options = [
  { value: 'system', label: appearanceStrings.system },
  { value: 'light', label: appearanceStrings.light },
  { value: 'dark', label: appearanceStrings.dark },
] as const satisfies readonly { value: AppearanceChoice; label: string }[];

// The "Apparence" card of the Profil tab (client) and of the Compte tab (provider): Système, Clair
// or Sombre. The choice is saved and applied at once (lib/appearance.ts).
export function AppearanceSection({ style }: Readonly<{ style?: StyleProp<ViewStyle> }>) {
  const { colors, typography, spacing } = useTheme();
  const [choice, setChoice] = useAppearance();

  return (
    <Card style={style}>
      <View style={{ gap: spacing.md }}>
        <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
          {appearanceStrings.title}
        </Text>
        <SegmentedControl
          options={options}
          value={choice}
          onChange={setChoice}
          accessibilityLabel={appearanceStrings.title}
        />
        <Text style={[typography.small, { color: colors.textMuted }]}>
          {appearanceStrings.hint}
        </Text>
      </View>
    </Card>
  );
}
