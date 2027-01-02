import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Keyboard, Pressable, Text, View, type TextInput } from 'react-native';

import { CONFIRM_WORDS, deleteMyAccount, isConfirmWord } from '@/components/account/delete-account';
import { deleteStrings } from '@/components/account/strings';
import { FormError } from '@/components/auth/FormError';
import { Button, Card, Screen, TextField, useToast } from '@/components/ui';
import { pickLanguage } from '@/i18n/languages';
import { useAuth } from '@/lib/auth';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Supprimer mon compte ?": explains what is erased and what is kept (what server/lib/account/delete.ts
// really does), asks the person to type the word (SUPPRIMER / حذف / DELETE) and the password (the server
// needs it), then DELETE /api/account. "Garder mon compte" comes first and filled; "Supprimer
// définitivement" is an outline in the error colour, enabled only when the word is right. On success: a
// toast, then signOut() (the root layout opens the login). It is in (app)/ so any logged-in user could open it; the row that leads here is
// only in the client Profil tab and the provider Compte tab, and the server answers 403 to an admin.
export default function DeleteAccountScreen() {
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const { signOut } = useAuth();
  const toast = useToast();
  const { t, i18n } = useTranslation();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [word, setWord] = useState('');
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  const language = pickLanguage(i18n.language);
  const shownWord = CONFIRM_WORDS[language];
  const wordRight = isConfirmWord(word, language);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const confirm = async () => {
    if (busy || !wordRight) return;
    Keyboard.dismiss();
    setFormError(undefined);
    if (password.length === 0) {
      setPasswordError(deleteStrings.passwordRequired);
      passwordRef.current?.focus();
      return;
    }
    setBusy(true);
    const result = await deleteMyAccount(password, {
      signOut,
      showToast: (message) => toast.show(message, 'success'),
    });
    if (result.ok) return; // signOut() closes this screen
    setBusy(false);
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
          accessibilityLabel={deleteStrings.back}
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
          {t('account.delete.question')}
        </Text>
      </View>

      <Card>
        <View style={{ gap: spacing.lg }}>
          <Text accessibilityRole="alert" style={[typography.bodyStrong, { color: colors.error }]}>
            {deleteStrings.warning}
          </Text>
          {list(deleteStrings.erasedTitle, deleteStrings.erased)}
          {list(deleteStrings.keptTitle, deleteStrings.kept)}
          {list(deleteStrings.alsoTitle, deleteStrings.also)}
        </View>
      </Card>

      <View style={{ gap: spacing.md }}>
        <TextField
          label={t('account.delete.wordLabel', { word: shownWord })}
          placeholder={shownWord}
          accessibilityHint={t('account.delete.wordHint')}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="next"
          value={word}
          onChangeText={(text) => {
            setWord(text);
            setFormError(undefined);
          }}
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {deleteStrings.passwordHelp}
        </Text>
        <TextField
          ref={passwordRef}
          label={deleteStrings.passwordLabel}
          placeholder={deleteStrings.passwordPlaceholder}
          leftIcon="lock"
          secure
          showPasswordLabel={deleteStrings.showPassword}
          hidePasswordLabel={deleteStrings.hidePassword}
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
          onSubmitEditing={confirm}
          error={passwordError}
        />
        <FormError message={formError} />
        <Button
          label={t('account.delete.keep')}
          variant="primary"
          disabled={busy}
          onPress={goBack}
        />
        <Button
          label={t('account.delete.deleteForever')}
          variant="criticalOutline"
          icon="trash-2"
          accessibilityHint={wordRight ? undefined : t('account.delete.wordHint')}
          disabled={!wordRight}
          loading={busy}
          onPress={confirm}
        />
      </View>
    </Screen>
  );
}
