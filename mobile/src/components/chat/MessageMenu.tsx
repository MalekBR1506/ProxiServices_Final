import Feather from '@expo/vector-icons/Feather';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Sheet } from '@/components/ui';
import { menuActions, type MenuAction } from '@/lib/chat-menu';
import { minTouchTarget, useTheme } from '@/lib/theme';

const ICONS = { reply: 'corner-up-left', copy: 'copy', delete: 'trash-2' } as const;

// The sheet of a long press on a message: Répondre, Copier, Supprimer pour moi. Deleting asks to
// confirm in the same sheet.
export function MessageMenu({
  visible,
  text,
  canReply,
  confirming,
  onAction,
  onConfirmDelete,
  onClose,
}: Readonly<{
  visible: boolean;
  // The message the menu is about.
  text: string;
  canReply: boolean;
  confirming: boolean;
  onAction: (action: MenuAction) => void;
  onConfirmDelete: () => void;
  onClose: () => void;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const labels = { reply: t('chat.reply'), copy: t('chat.copy'), delete: t('chat.delete') };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={confirming ? t('chat.delete') : t('chat.menuTitle')}
      closeLabel={t('buttons.close')}
    >
      <View style={{ gap: spacing.md }}>
        <Text numberOfLines={2} style={[typography.small, { color: colors.textMuted }]}>
          {text}
        </Text>
        {confirming ? (
          <>
            <Text style={[typography.body, { color: colors.text }]}>{t('chat.deleteConfirm')}</Text>
            <Button label={t('chat.deleteConfirmButton')} onPress={onConfirmDelete} />
            <Button label={t('buttons.cancel')} variant="secondary" onPress={onClose} />
          </>
        ) : (
          menuActions(canReply).map((action) => {
            const color = action === 'delete' ? colors.error : colors.text;
            return (
              <Pressable
                key={action}
                accessibilityRole="button"
                onPress={() => onAction(action)}
                testID={`menu-${action}`}
                style={{
                  minHeight: minTouchTarget,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                }}
              >
                <Feather name={ICONS[action]} size={22} color={color} />
                <Text style={[typography.bodyStrong, { color }]}>{labels[action]}</Text>
              </Pressable>
            );
          })
        )}
      </View>
    </Sheet>
  );
}
