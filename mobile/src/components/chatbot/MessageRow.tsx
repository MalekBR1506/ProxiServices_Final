import { View } from 'react-native';

import { MessageBubble } from '@/components/chatbot/MessageBubble';
import { ProviderSuggestions } from '@/components/chatbot/ProviderSuggestions';
import type { ChatMessage } from '@/lib/chatbot';
import { providersToShow } from '@/lib/chat-format';

// One row of the list: the bubble and, under an assistant bubble that suggests providers, its cards.
// Every such message keeps its own cards, not only the last one.
export function MessageRow({ message }: Readonly<{ message: ChatMessage }>) {
  const providers = providersToShow(message);
  if (providers.length === 0) return <MessageBubble message={message} />;

  return (
    <View>
      <MessageBubble message={message} />
      <ProviderSuggestions providers={providers} text={message.text} />
    </View>
  );
}
