import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { LoginHero } from '@/components/auth/LoginHero';
import { authStrings, resetStrings } from '@/components/auth/strings';
import { useLoginForm } from '@/components/auth/useLoginForm';
import { Button, Screen, TextField } from '@/components/ui';
import { minTouchTarget, useTheme } from '@/lib/theme';

// Login screen (docs/design/screens/10-login.png): email and password, then POST /api/auth/login.
// After a good answer the root layout opens the tabs of the role (lib/auth-routes.ts).
export default function LoginScreen() {
  const { colors, typography, spacing, auth } = useTheme();
  // Renders again when the language changes (authStrings reads the current language).
  useTranslation();
  const form = useLoginForm();

  return (
    <Screen hero={<LoginHero />}>
      <View style={{ gap: auth.titleGap, marginBottom: spacing.lg }}>
        <Text style={[typography.title, { color: colors.text }]}>{authStrings.loginTitle}</Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>{authStrings.loginLead}</Text>
      </View>

      <View style={{ gap: auth.fieldGap }}>
        <TextField
          label={authStrings.emailLabel}
          placeholder={authStrings.emailPlaceholder}
          leftIcon="mail"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          {...form.fieldProps('email', 'password')}
        />
        <TextField
          label={authStrings.passwordLabel}
          placeholder={authStrings.loginPasswordPlaceholder}
          leftIcon="lock"
          secure
          showPasswordLabel={authStrings.showPassword}
          hidePasswordLabel={authStrings.hidePassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          {...form.fieldProps('password')}
        />
        <Link
          href="/forgot-password"
          accessibilityRole="link"
          style={[
            typography.bodyStrong,
            {
              color: colors.text,
              alignSelf: 'flex-end',
              paddingVertical: (minTouchTarget - typography.bodyStrong.lineHeight) / 2,
            },
          ]}
        >
          {resetStrings.link}
        </Link>
        <FormError message={form.formError} />
        <Button
          label={authStrings.loginSubmit}
          onPress={form.submit}
          loading={form.busy}
          style={{ marginTop: spacing.sm }}
        />
      </View>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          columnGap: spacing.xs,
          marginTop: spacing.lg,
        }}
      >
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {authStrings.loginNoAccount}
        </Text>
        <Link
          href="/register"
          accessibilityRole="link"
          style={[
            typography.bodyStrong,
            {
              color: colors.text,
              paddingVertical: (minTouchTarget - typography.bodyStrong.lineHeight) / 2,
            },
          ]}
        >
          {authStrings.loginCreateAccount}
        </Link>
      </View>
    </Screen>
  );
}
