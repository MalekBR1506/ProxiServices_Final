import { View } from 'react-native';

import { MessageBubble } from '@/components/chatbot/MessageBubble';
import { ProviderSuggestions } from '@/components/chatbot/ProviderSuggestions';
import { SaveNeedButton } from '@/components/chatbot/SaveNeedButton';
import type { ChatMessage } from '@/lib/chatbot';
import { providersToShow } from '@/lib/chat-format';
import { offersSaveNeed, type SaveNeedState } from '@/lib/need-save';

// One row of the list: the bubble and, under an assistant bubble that suggests providers, its cards, or
// "Enregistrer ma demande" when the assistant offers to save the need. Every such message keeps its own
// cards and its own button, not only the last one.
export function MessageRow({
  message,
  needState,
  onSaveNeed,
}: Readonly<{
  message: ChatMessage;
  needState?: SaveNeedState;
  onSaveNeed?: (message: ChatMessage) => void;
}>) {
  const providers = providersToShow(message);
  const offer = offersSaveNeed(message) && onSaveNeed !== undefined;
  if (providers.length === 0 && !offer) return <MessageBubble message={message} />;

  return (
    <View>
      <MessageBubble message={message} />
      {providers.length > 0 ? (
        <ProviderSuggestions providers={providers} text={message.text} />
      ) : null}
      {offer ? <SaveNeedButton state={needState} onSave={() => onSaveNeed(message)} /> : null}
    </View>
  );
}
