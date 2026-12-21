import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Keyboard, Pressable, Text, View, type TextInput } from 'react-native';

import { deleteMyAccount } from '@/components/account/delete-account';
import { deleteKeys, deleteListKeys } from '@/components/account/strings';
import { FormError } from '@/components/auth/FormError';
import { Button, Card, Screen, Sheet, TextField, useToast } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import { useAuth } from '@/lib/auth';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Supprimer mon compte": explains what is erased and what is kept, asks for the password, then a
// confirmation sheet before DELETE /api/account. On success: a toast, then signOut() (the root layout
// opens the login). It is in (app)/ so any logged-in user could open it; the row that leads here is
// only in the client Profil tab and the provider Compte tab, and the server answers 403 to an admin.
export default function DeleteAccountScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const { signOut } = useAuth();
  const toast = useToast();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const strings = textsWith(t, deleteKeys);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  // The button of the form: only checks the password is not empty, then asks to confirm.
  const ask = () => {
    if (busy) return;
    Keyboard.dismiss();
    setFormError(undefined);
    if (password.length === 0) {
      setPasswordError(strings.passwordRequired);
      passwordRef.current?.focus();
      return;
    }
    setConfirming(true);
  };

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    const result = await deleteMyAccount(password, {
      signOut,
      showToast: (message) => toast.show(message, 'success'),
    });
    if (result.ok) return; // signOut() closes this screen
    setBusy(false);
    setConfirming(false);
    setPasswordError(result.failure.passwordError);
    setFormError(result.failure.general);
  };

  const list = (title: string, items: readonly string[]) => (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {title}
      </Text>
      {items.map((item) => (
        <View key={item} style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Text style={[typography.body, { color: colors.textMuted }]}>•</Text>
          <Text style={[typography.body, { color: colors.textMuted, flex: 1 }]}>{item}</Text>
        </View>
      ))}
    </View>
  );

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

      <Card>
        <View style={{ gap: spacing.lg }}>
          <Text accessibilityRole="alert" style={[typography.bodyStrong, { color: colors.error }]}>
            {strings.warning}
          </Text>
          {list(
            strings.erasedTitle,
            deleteListKeys.erased.map((key) => t(key)),
          )}
          {list(
            strings.keptTitle,
            deleteListKeys.kept.map((key) => t(key)),
          )}
          {list(
            strings.alsoTitle,
            deleteListKeys.also.map((key) => t(key)),
          )}
        </View>
      </Card>

      <View style={{ gap: spacing.md }}>
        <Text style={[typography.body, { color: colors.textMuted }]}>{strings.passwordHelp}</Text>
        <TextField
          ref={passwordRef}
          label={strings.passwordLabel}
          placeholder={strings.passwordPlaceholder}
          leftIcon="lock"
          secure
          showPasswordLabel={strings.showPassword}
          hidePasswordLabel={strings.hidePassword}
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          autoComplete="current-password"
          returnKeyType="done"
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            setPasswordError(undefined);
            setFormError(undefined);
          }}
          onSubmitEditing={ask}
          error={passwordError}
        />
        <FormError message={formError} />
        <Button label={strings.submit} variant="critical" icon="trash-2" onPress={ask} />
        <Button label={strings.cancel} variant="ghost" onPress={goBack} />
      </View>

      <Sheet
        visible={confirming}
        onClose={() => (busy ? undefined : setConfirming(false))}
        title={strings.confirmTitle}
        closeLabel={strings.close}
      >
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.body, { color: colors.textMuted }]}>{strings.confirmText}</Text>
          <Button
            label={strings.confirmSubmit}
            variant="critical"
            loading={busy}
            onPress={confirm}
          />
          <Button
            label={strings.cancel}
            variant="ghost"
            disabled={busy}
            onPress={() => setConfirming(false)}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
