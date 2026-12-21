import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import { minTouchTarget, useTheme } from '@/lib/theme';

// The red "Supprimer mon compte" row at the bottom of the Profil tab of a client and of the Compte tab
// of a provider (not the admin: the server refuses it). It only opens the screen that explains what is
// erased and asks for the password; nothing is deleted from here.
export function DeleteAccountRow() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const label = t('account.delete.title');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push('/delete-account')}
      style={{
        minHeight: minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.sm,
        marginTop: spacing.xl,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: colors.error,
      }}
    >
      <Feather name="trash-2" size={20} color={colors.error} />
      <Text style={[typography.bodyStrong, { color: colors.error }]}>{label}</Text>
    </Pressable>
  );
}
