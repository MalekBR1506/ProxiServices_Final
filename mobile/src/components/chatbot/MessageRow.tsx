import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { FlagSheet } from '@/components/chatbot/FlagSheet';
import { MessageBubble } from '@/components/chatbot/MessageBubble';
import { ProviderSuggestions } from '@/components/chatbot/ProviderSuggestions';
import { SaveNeedButton } from '@/components/chatbot/SaveNeedButton';
import { Button } from '@/components/ui';
import type { ChatMessage } from '@/lib/chatbot';
import { cardBookingHref, openBookingHref } from '@/lib/chat-booking';
import { providersToShow } from '@/lib/chat-format';
import {
  canFlag,
  flagArea,
  flagSheetOpen,
  pendingReason,
  type FlagAnswerState,
  type FlagReasonValue,
} from '@/lib/flag-answer';
import { offersSaveNeed, type SaveNeedState } from '@/lib/need-save';
import { useTheme } from '@/lib/theme';

// One row of the list: the bubble and, under an assistant bubble that suggests providers, its cards, or
// "Enregistrer ma demande" when the assistant offers to save the need. Every such message keeps its own
// cards and its own button, not only the last one. A long press on an assistant bubble opens the menu
// "Signaler cette réponse"; once flagged, a short thanks is shown under the bubble.
export function MessageRow({
  message,
  needState,
  onSaveNeed,
  flagState,
  onFlag,
}: Readonly<{
  message: ChatMessage;
  needState?: SaveNeedState;
  onSaveNeed?: (message: ChatMessage) => void;
  flagState?: FlagAnswerState;
  onFlag?: (message: ChatMessage, reason: FlagReasonValue) => void;
}>) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  // The reason that was picked: the menu stays open with a spinner on it until the flag is sent.
  const [picked, setPicked] = useState<FlagReasonValue | null>(null);
  const providers = providersToShow(message);
  const offer = offersSaveNeed(message) && onSaveNeed !== undefined;
  const area = flagArea(flagState);
  const flaggable = onFlag !== undefined && canFlag(message);
  const sheetVisible = flagSheetOpen(menuOpen, picked, flagState);
  const bookingHref = openBookingHref(message);

  return (
    <View>
      <MessageBubble
        message={message}
        onLongPress={
          flaggable && area.canOpenMenu
            ? () => {
                setPicked(null);
                setMenuOpen(true);
              }
            : undefined
        }
        longPressLabel={t('chat.flag.title')}
      />
      {providers.length > 0 ? (
        <ProviderSuggestions
          providers={providers}
          text={message.text}
          onPressProvider={(provider) => router.push(cardBookingHref(provider, message))}
        />
      ) : null}
      {bookingHref === null ? null : (
        <View style={{ marginTop: spacing.sm, alignItems: 'flex-start' }}>
          <Button
            label={t('chat.booking.open')}
            variant="primary"
            size="sm"
            icon="calendar"
            onPress={() => router.push(bookingHref)}
            testID="chat-open-booking"
          />
        </View>
      )}
      {offer ? <SaveNeedButton state={needState} onSave={() => onSaveNeed(message)} /> : null}
      {area.showThanks || area.showError ? (
        <View
          accessible
          accessibilityRole={area.showError ? 'alert' : undefined}
          accessibilityLiveRegion="polite"
          testID={area.showError ? 'chat-flag-error' : 'chat-flag-thanks'}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            marginTop: spacing.sm,
          }}
        >
          <Feather
            name={area.showError ? 'alert-circle' : 'check-circle'}
            size={22}
            color={area.showError ? colors.error : colors.text}
          />
          <Text
            style={[
              typography.small,
              { color: area.showError ? colors.error : colors.text, flexShrink: 1 },
            ]}
          >
            {area.showError ? t('chat.flag.error') : t('chat.flag.thanks')}
          </Text>
        </View>
      ) : null}
      {flaggable ? (
        <FlagSheet
          visible={sheetVisible}
          disabled={area.reasonsDisabled}
          pending={pendingReason(picked, flagState)}
          onClose={() => setMenuOpen(false)}
          onPick={(reason) => {
            setPicked(reason);
            onFlag(message, reason);
          }}
        />
      ) : null}
    </View>
  );
}
