import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { LANGUAGE_NAMES, LANGUAGES, setLanguage, type AppLanguage, pickLanguage } from '@/i18n';
import { minTouchTarget, useTheme } from '@/lib/theme';

// The language picker of the Profil tab (client) and the Compte tab (provider): the three languages,
// each written in its own language, the chosen one marked with a check. A tap changes the texts of the
// whole app at once and saves the choice (i18n/storage.ts).
export function LanguagePicker() {
  const { t, i18n } = useTranslation();
  const { colors, typography, spacing, statRow } = useTheme();
  const current: AppLanguage = pickLanguage(i18n.language);

  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {t('language.title')}
      </Text>
      <Card size="sm" style={{ paddingVertical: 0 }}>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('language.title')}>
          {LANGUAGES.map((language, index) => {
            const selected = language === current;
            const name = LANGUAGE_NAMES[language];
            return (
              <Pressable
                key={language}
                accessibilityRole="radio"
                accessibilityLabel={selected ? `${name}, ${t('language.selected')}` : name}
                accessibilityState={{ selected, checked: selected }}
                onPress={() => void setLanguage(language)}
                style={{
                  minHeight: minTouchTarget,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: spacing.md,
                  borderTopWidth: index === 0 ? 0 : statRow.dividerWidth,
                  borderTopColor: colors.line,
                }}
              >
                <Text
                  style={[
                    selected ? typography.bodyStrong : typography.body,
                    { color: colors.text },
                  ]}
                >
                  {name}
                </Text>
                {selected ? <Feather name="check" size={20} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Card>
    </View>
  );
}
