import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { needArea, type SaveNeedState } from '@/lib/need-save';
import { useTheme } from '@/lib/theme';

// Under an assistant bubble that offers to save the need: "Enregistrer ma demande", then the
// confirmation once it is saved (the button does not come back for that message). While it is sent the
// button is disabled; after a failure the error is shown with the button, to try again.
export function SaveNeedButton({
  state,
  onSave,
}: Readonly<{ state: SaveNeedState | undefined; onSave: () => void }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const area = needArea(state);

  return (
    <View style={{ marginTop: spacing.sm, gap: spacing.sm, alignItems: 'flex-start' }}>
      {area.showButton ? (
        <Button
          label={t('chat.saveNeed.button')}
          variant="primary"
          size="sm"
          icon="bookmark"
          loading={area.buttonLoading}
          disabled={area.buttonDisabled}
          onPress={onSave}
          testID="chat-save-need"
        />
      ) : null}
      {area.showConfirmation ? (
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={t('chat.saveNeed.saved')}
          testID="chat-save-need-saved"
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
        >
          <Feather name="check-circle" size={22} color={colors.text} />
          <Text style={[typography.small, { color: colors.text, flexShrink: 1 }]}>
            {t('chat.saveNeed.saved')}
          </Text>
        </View>
      ) : null}
      {area.showError ? (
        <View
          accessible
          accessibilityRole="alert"
          testID="chat-save-need-error"
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
        >
          <Feather name="alert-circle" size={22} color={colors.error} />
          <Text style={[typography.small, { color: colors.error, flexShrink: 1 }]}>
            {t('chat.saveNeed.error')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
