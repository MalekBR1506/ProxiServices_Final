import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { I18nManager, Pressable, Switch, Text, View } from 'react-native';

import { COMING_SOON_KEYS, SETTING_KEYS } from '@/components/notifications/settings';
import { getSettingsStrings } from '@/components/notifications/settingsStrings';
import { useNotificationSettings } from '@/components/notifications/useNotificationSettings';
import { Card, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { useAppLocale } from '@/lib/locale';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Notifications": the switches of the logged-in user, opened from Profil. A whole row is the switch.
export default function NotificationSettingsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors, typography, spacing, radius } = useTheme();
  const locale = useAppLocale();
  const strings = getSettingsStrings(locale);
  const { settings, error, loading, refresh, saving, change } = useNotificationSettings();

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  let body;
  if (settings) {
    body = (
      <View style={{ gap: spacing.md }}>
        {SETTING_KEYS.map((key) => {
          const { title, description } = strings.items[key];
          const busy = saving.includes(key);
          const soon = COMING_SOON_KEYS.includes(key);
          return (
            <Card key={key} size="sm">
              <Pressable
                accessibilityRole="switch"
                accessibilityLabel={title}
                accessibilityHint={description}
                accessibilityState={{ checked: settings[key], disabled: busy || soon, busy }}
                disabled={busy || soon}
                onPress={async () => {
                  if (!(await change(key, !settings[key]))) toast.show(strings.saveFailed, 'error');
                }}
                testID={`setting-${key}`}
                style={{
                  minHeight: minTouchTarget,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                }}
              >
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Text style={[typography.bodyStrong, { color: colors.text }]}>{title}</Text>
                  <Text style={[typography.small, { color: colors.textMuted }]}>{description}</Text>
                </View>
                {soon ? (
                  <Text style={[typography.small, { color: colors.textMuted }]}>
                    {strings.comingSoon}
                  </Text>
                ) : null}
                {/* The row is the control: the switch only shows the value. */}
                {soon ? null : (
                  <View
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    <Switch
                      value={settings[key]}
                      trackColor={{ true: colors.primary, false: colors.surfaceAlt }}
                      thumbColor={settings[key] ? colors.onPrimary : colors.textMuted}
                      ios_backgroundColor={colors.surfaceAlt}
                    />
                  </View>
                )}
              </Pressable>
            </Card>
          );
        })}
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Feather name="info" size={20} color={colors.textMuted} />
          <Text style={[typography.small, { color: colors.textMuted, flex: 1 }]}>
            {strings.alwaysSent}
          </Text>
        </View>
      </View>
    );
  } else if (error && !loading) {
    body = (
      <ErrorState
        title={strings.errorTitle}
        message={strings.errorMessage}
        retryLabel={strings.retry}
        onRetry={refresh}
      />
    );
  } else {
    body = <LoadingState variant="skeleton" rows={3} label={strings.loading} />;
  }

  return (
    <Screen contentStyle={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.back}
          hitSlop={spacing.sm}
          onPress={goBack}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            marginStart: -spacing.md,
          }}
        >
          <Feather
            name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
            size={24}
            color={colors.text}
          />
        </Pressable>
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {strings.title}
        </Text>
      </View>
      <Text style={[typography.body, { color: colors.textMuted }]}>{strings.intro}</Text>
      {body}
    </Screen>
  );
}
