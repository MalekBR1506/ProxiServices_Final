import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';

import { ListRow } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import { deleteStrings } from './strings';

// The "Supprimer mon compte" row at the bottom of the Profil tab of a client and of the Compte tab of a
// provider (not the admin: the server refuses it). A ListRow (red bin, chevron, press state): it only
// opens the screen that explains what is erased and asks for the password; nothing is deleted here.
export function DeleteAccountRow() {
  const router = useRouter();
  const { colors, spacing } = useTheme();

  return (
    <ListRow
      title={deleteStrings.row}
      leading={<Feather name="trash-2" size={22} color={colors.error} />}
      onPress={() => router.push('/delete-account')}
      style={{ marginTop: spacing.xl }}
      testID="delete-account-row"
    />
  );
}
