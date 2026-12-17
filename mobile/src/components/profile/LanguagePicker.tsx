import Feather from '@expo/vector-icons/Feather';
import { reloadAppAsync } from 'expo';
import { useTranslation } from 'react-i18next';
import { Alert, I18nManager, Pressable, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { LANGUAGE_NAMES, LANGUAGES, pickLanguage, setLanguage, type AppLanguage } from '@/i18n';
import { applyDirectionAndReload, needsReload } from '@/i18n/direction';
import { minTouchTarget, useTheme } from '@/lib/theme';

// The language picker of the Profil tab (client) and the Compte tab (provider): the three languages,
// each written in its own language, the chosen one marked with a check. A tap changes the texts of the
// whole app at once and saves the choice (i18n/storage.ts).
export function LanguagePicker() {
  const { t, i18n } = useTranslation();
  const { colors, typography, spacing, statRow } = useTheme();
  const current: AppLanguage = pickLanguage(i18n.language);

  // French <-> English: the texts change at once. To or from Arabic the layout direction changes too,
  // which needs a restart (i18n/direction.ts): ask first, then save, set the direction and reload.
  // In Expo Go the restart works but the layout stays left to right (Expo Go resets RTL).
  const choose = (language: AppLanguage) => {
    if (language === current) return;
    if (!needsReload(current, language)) {
      void setLanguage(language);
      return;
    }
    Alert.alert(t('language.rtlTitle'), t('language.rtlMessage'), [
      { text: t('language.cancel'), style: 'cancel' },
      {
        text: t('language.rtlConfirm'),
        onPress: () => {
          void (async () => {
            await setLanguage(language);
            const outcome = await applyDirectionAndReload(language, {
              i18nManager: I18nManager,
              reload: () => reloadAppAsync('Language direction changed'),
            });
            if (outcome === 'restart-needed') {
              Alert.alert(t('language.title'), t('language.restartManually'));
            }
          })();
        },
      },
    ]);
  };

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
                onPress={() => choose(language)}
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
