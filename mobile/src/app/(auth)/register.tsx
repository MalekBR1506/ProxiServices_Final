import Feather from '@expo/vector-icons/Feather';
import { Link, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { RoleCard } from '@/components/auth/RoleCard';
import { authStrings } from '@/components/auth/strings';
import { useRegisterForm } from '@/components/auth/useRegisterForm';
import { Button, Screen, TextField } from '@/components/ui';
import { minTouchTarget, useTheme } from '@/lib/theme';

const clientPhoto = require('../../../assets/images/role-client.jpg');
const providerPhoto = require('../../../assets/images/role-provider.jpg');

// Register screen (docs/design/screens/11-register.png): role choice, then name, email, phone and
// password. The checks are the server's (components/auth/validation.ts), then POST /api/auth/register.
export default function RegisterScreen() {
  const { colors, typography, spacing, auth } = useTheme();
  const router = useRouter();
  // Renders again when the language changes (authStrings reads the current language).
  useTranslation();
  const form = useRegisterForm();

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/login'));

  return (
    <Screen>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={authStrings.back}
        onPress={goBack}
        style={{
          width: auth.backSize,
          height: auth.backSize,
          borderRadius: auth.backSize / 2,
          backgroundColor: colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: auth.headerGap,
        }}
      >
        <Feather
          name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
          size={auth.backIconSize}
          color={colors.text}
        />
      </Pressable>

      <View style={{ gap: auth.titleGap, marginBottom: spacing.lg }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {authStrings.registerTitle}
        </Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {authStrings.registerLead}
        </Text>
      </View>

      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={authStrings.roleGroup}
        style={{ flexDirection: 'row', gap: auth.role.gap, marginBottom: auth.sectionGap }}
      >
        <RoleCard
          label={authStrings.roleClient}
          photo={clientPhoto}
          selected={form.role === 'CLIENT'}
          onSelect={() => form.setRole('CLIENT')}
        />
        <RoleCard
          label={authStrings.roleProvider}
          photo={providerPhoto}
          selected={form.role === 'PROVIDER'}
          onSelect={() => form.setRole('PROVIDER')}
        />
      </View>

      <View style={{ gap: auth.fieldGap }}>
        <TextField
          label={authStrings.nameLabel}
          placeholder={authStrings.namePlaceholder}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          {...form.fieldProps('name', 'email')}
        />
        <TextField
          label={authStrings.emailLabel}
          placeholder={authStrings.emailPlaceholder}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          {...form.fieldProps('email', 'phone')}
        />
        <TextField
          label={authStrings.phoneLabel}
          placeholder={authStrings.phonePlaceholder}
          prefix={authStrings.phonePrefix}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={17}
          {...form.fieldProps('phone', 'password')}
        />
        <TextField
          label={authStrings.passwordLabel}
          placeholder={authStrings.passwordPlaceholder}
          secure
          showPasswordLabel={authStrings.showPassword}
          hidePasswordLabel={authStrings.hidePassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          strength={form.strength}
          strengthLabel={form.strengthLabel}
          {...form.fieldProps('password')}
        />
        <FormError message={form.formError} />
        <Button
          label={authStrings.registerSubmit}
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
          {authStrings.registerHaveAccount}
        </Text>
        <Link
          href="/login"
          replace
          accessibilityRole="link"
          style={[
            typography.bodyStrong,
            {
              color: colors.text,
              paddingVertical: (minTouchTarget - typography.bodyStrong.lineHeight) / 2,
            },
          ]}
        >
          {authStrings.registerLogin}
        </Link>
      </View>
    </Screen>
  );
}
