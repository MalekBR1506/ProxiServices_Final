import Feather from '@expo/vector-icons/Feather';
import { Text, View } from 'react-native';

import { Button, Card, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/lib/theme';

import { verifyStrings } from './strings';
import { useVerifyEmail } from './useVerifyEmail';

// "Vérifiez votre e-mail": a card at the top of the Profil tab of a client and of the Compte tab of a
// provider, shown only while the email is not verified. A user who did not verify can still use the app:
// this is a reminder, not a wall. It holds the field for the 6-digit code that was sent by email, the
// "Vérifier" button and "Renvoyer le code" (which waits a few seconds after each use).
// A provider also reads why it matters: an admin can only approve a provider whose email is verified.
export function VerifyEmailBanner() {
  const { colors, typography, spacing, radius } = useTheme();
  const { user } = useAuth();
  const form = useVerifyEmail();

  // After the hooks: the card is only for a user whose email is known to be not verified (a user saved
  // on the phone before the server sent this field has none: the refresh from the server fills it).
  if (!user || user.emailVerified !== false) return null;

  const resendLabel =
    form.secondsLeft > 0 ? verifyStrings.resendIn(form.secondsLeft) : verifyStrings.resend;

  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={{
              width: spacing.xxl,
              height: spacing.xxl,
              borderRadius: radius.full,
              backgroundColor: colors.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name="mail" size={spacing.lg} color={colors.primary} />
          </View>
          <Text
            accessibilityRole="header"
            style={[typography.heading, { flex: 1, color: colors.text }]}
          >
            {verifyStrings.title}
          </Text>
        </View>

        <Text style={[typography.body, { color: colors.textMuted }]}>
          {verifyStrings.text(user.email)}
        </Text>
        {user.role === 'PROVIDER' ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>
            {verifyStrings.providerNote}
          </Text>
        ) : null}

        <TextField
          label={verifyStrings.codeLabel}
          placeholder={verifyStrings.codePlaceholder}
          leftIcon="hash"
          value={form.code}
          onChangeText={form.changeCode}
          error={form.error}
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          importantForAutofill="yes"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={form.submit}
          editable={!form.verifying}
        />

        {form.notice ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}
          >
            <Feather
              name="check-circle"
              size={spacing.lg}
              color={colors.primary}
              style={{ marginTop: (typography.body.lineHeight - spacing.lg) / 2 }}
            />
            <Text style={[typography.body, { flex: 1, color: colors.text }]}>{form.notice}</Text>
          </View>
        ) : null}

        <Button
          label={verifyStrings.submit}
          loading={form.verifying}
          onPress={form.submit}
          accessibilityHint={verifyStrings.text(user.email)}
        />
        <Button
          label={resendLabel}
          variant="ghost"
          loading={form.resending}
          disabled={form.secondsLeft > 0 || form.verifying}
          onPress={form.resend}
        />
      </View>
    </Card>
  );
}
