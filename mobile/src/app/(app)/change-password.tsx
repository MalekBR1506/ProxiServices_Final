import { useRef, type ComponentRef } from 'react';
import { Text, View, type TextInput } from 'react-native';

import { BackButton } from '@/components/auth/BackButton';
import { FormError } from '@/components/auth/FormError';
import { authStrings, changeStrings, passwordFieldStrings } from '@/components/auth/strings';
import { useChangePassword } from '@/components/auth/useChangePassword';
import { Button, Screen, TextField } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// "Changer le mot de passe", opened from the Profil tab of a client and the Compte tab of a provider
// (components/auth/useChangePassword.ts).
export default function ChangePasswordScreen() {
  const { colors, typography, spacing, auth } = useTheme();
  const form = useChangePassword();
  const newPasswordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmationRef = useRef<ComponentRef<typeof TextInput>>(null);

  return (
    <Screen>
      <BackButton onPress={form.goBack} />

      <View style={{ gap: auth.titleGap, marginBottom: spacing.lg }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {changeStrings.title}
        </Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>{changeStrings.lead}</Text>
      </View>

      <View style={{ gap: auth.fieldGap }}>
        <TextField
          label={changeStrings.currentLabel}
          leftIcon="lock"
          secure
          showPasswordLabel={authStrings.showPassword}
          hidePasswordLabel={authStrings.hidePassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => newPasswordRef.current?.focus()}
          value={form.currentPassword}
          onChangeText={form.changeCurrent}
          error={form.currentError}
        />
        <TextField
          ref={newPasswordRef}
          label={changeStrings.newLabel}
          placeholder={authStrings.passwordPlaceholder}
          leftIcon="lock"
          secure
          showPasswordLabel={authStrings.showPassword}
          hidePasswordLabel={authStrings.hidePassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => confirmationRef.current?.focus()}
          value={form.newPassword}
          onChangeText={form.changeNew}
          strength={form.strength}
          strengthLabel={form.strengthLabel}
          error={form.newError}
        />
        <TextField
          ref={confirmationRef}
          label={passwordFieldStrings.confirmLabel}
          leftIcon="lock"
          secure
          showPasswordLabel={authStrings.showPassword}
          hidePasswordLabel={authStrings.hidePassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={form.submit}
          value={form.confirmation}
          onChangeText={form.changeConfirmation}
          error={form.confirmationError}
        />
        <FormError message={form.formError} />
        <Button
          label={changeStrings.save}
          onPress={form.submit}
          loading={form.busy}
          style={{ marginTop: spacing.sm }}
        />
      </View>
    </Screen>
  );
}
