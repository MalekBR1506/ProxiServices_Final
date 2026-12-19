import { Text, View } from 'react-native';

import { CodeBoxes } from '@/components/auth/CodeBoxes';
import { CodeTimer } from '@/components/auth/CodeTimer';
import { verifyStrings } from '@/components/auth/strings';
import { useVerifyEmail } from '@/components/auth/useVerifyEmail';
import { Button, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/lib/theme';

// "Vérifiez votre e-mail": shown after the sign up, and at each login until the code of the email is
// typed. Nothing else of the app opens before (lib/auth-routes.ts).
export default function VerifyEmailScreen() {
  const { colors, typography, spacing, auth } = useTheme();
  const { user, signOut } = useAuth();
  const form = useVerifyEmail();

  const resendLabel =
    form.secondsLeft > 0 ? verifyStrings.resendIn(form.secondsLeft) : verifyStrings.resend;

  return (
    <Screen>
      <View style={{ gap: auth.titleGap, marginBottom: spacing.lg }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {verifyStrings.title}
        </Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>{verifyStrings.text}</Text>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{user?.email}</Text>
        {user?.role === 'PROVIDER' ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>
            {verifyStrings.providerNote}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: auth.fieldGap }}>
        <CodeBoxes
          label={verifyStrings.codeLabel}
          value={form.code}
          onChangeText={form.changeCode}
          onSubmit={form.submit}
          error={form.error}
        />
        {form.sentAt !== null ? (
          <CodeTimer
            key={form.sentAt}
            sentAt={form.sentAt}
            loading={form.resending}
            onResend={form.resend}
          />
        ) : null}
        {form.notice ? (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[typography.body, { color: colors.text }]}
          >
            {form.notice}
          </Text>
        ) : null}

        <Button label={verifyStrings.submit} loading={form.verifying} onPress={form.submit} />
        <Button
          label={resendLabel}
          variant="ghost"
          loading={form.resending}
          disabled={form.secondsLeft > 0 || form.verifying}
          onPress={form.resend}
        />
        <Button label={verifyStrings.logout} variant="ghost" onPress={() => void signOut()} />
      </View>
    </Screen>
  );
}
