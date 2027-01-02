import { Text, View } from 'react-native';

import { BackButton } from '@/components/auth/BackButton';
import { CodeBoxes } from '@/components/auth/CodeBoxes';
import { CodeTimer } from '@/components/auth/CodeTimer';
import { FormError } from '@/components/auth/FormError';
import { authStrings, passwordFieldStrings, resetStrings } from '@/components/auth/strings';
import { useForgotPassword } from '@/components/auth/useForgotPassword';
import { Button, Screen, TextField } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// "Mot de passe oublié": email, then the 6-digit code, then the new password
// (components/auth/useForgotPassword.ts).
export default function ForgotPasswordScreen() {
  const { colors, typography, spacing, auth } = useTheme();
  const form = useForgotPassword();

  const titles = {
    email: { title: resetStrings.emailTitle, lead: resetStrings.emailLead },
    code: { title: resetStrings.codeTitle, lead: resetStrings.codeLead },
    password: { title: resetStrings.passwordTitle, lead: resetStrings.passwordLead },
  }[form.step];
  const submitLabel = {
    email: resetStrings.sendCode,
    code: resetStrings.continue,
    password: resetStrings.save,
  }[form.step];
  const resendLabel =
    form.secondsLeft > 0 ? resetStrings.resendIn(form.secondsLeft) : resetStrings.resend;

  return (
    <Screen>
      <BackButton onPress={form.goBack} />

      <View style={{ gap: auth.titleGap, marginBottom: spacing.lg }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {titles.title}
        </Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>{titles.lead}</Text>
        {form.step === 'code' ? (
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{form.email.trim()}</Text>
        ) : null}
      </View>

      <View style={{ gap: auth.fieldGap }}>
        {form.step === 'email' ? (
          <TextField
            key="email"
            label={authStrings.emailLabel}
            placeholder={authStrings.emailPlaceholder}
            leftIcon="mail"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="done"
            autoFocus
            value={form.email}
            onChangeText={form.changeEmail}
            onSubmitEditing={form.submit}
            error={form.fieldError}
          />
        ) : null}

        {form.step === 'code' ? (
          <CodeBoxes
            label={resetStrings.codeLabel}
            value={form.code}
            onChangeText={form.changeCode}
            onSubmit={form.submit}
            error={form.fieldError}
          />
        ) : null}
        {form.step === 'code' && form.sentAt !== null ? (
          <CodeTimer key={form.sentAt} sentAt={form.sentAt} />
        ) : null}

        {form.step === 'password' ? (
          <TextField
            key="password"
            label={resetStrings.passwordLabel}
            placeholder={authStrings.passwordPlaceholder}
            leftIcon="lock"
            secure
            showPasswordLabel={authStrings.showPassword}
            hidePasswordLabel={authStrings.hidePassword}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            autoFocus
            value={form.password}
            onChangeText={form.changePassword}
            onSubmitEditing={form.submit}
            strength={form.strength}
            strengthLabel={form.strengthLabel}
            error={form.fieldError}
          />
        ) : null}
        {form.step === 'password' ? (
          <TextField
            key="confirmation"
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
            value={form.confirmation}
            onChangeText={form.changeConfirmation}
            onBlur={form.leaveConfirmation}
            onSubmitEditing={form.submit}
            error={form.mismatch}
          />
        ) : null}

        <FormError message={form.formError} />
        <Button
          label={submitLabel}
          onPress={form.submit}
          loading={form.busy}
          disabled={!form.canSubmit}
          style={{ marginTop: spacing.sm }}
        />
        {form.step === 'code' ? (
          <>
            <Button
              label={resendLabel}
              variant="ghost"
              loading={form.resending}
              disabled={form.secondsLeft > 0 || form.busy}
              onPress={form.resend}
            />
            {form.notice ? (
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={[typography.body, { color: colors.text }]}
              >
                {form.notice}
              </Text>
            ) : null}
          </>
        ) : null}
        {form.step === 'code' ? (
          <Button
            label={resetStrings.changeEmail}
            variant="ghost"
            disabled={form.busy}
            onPress={form.changeAddress}
          />
        ) : null}
      </View>
    </Screen>
  );
}
