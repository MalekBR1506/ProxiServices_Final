import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import { createPoller } from '@/lib/chat';
import {
  CONVERSATIONS_PATH,
  CONVERSATIONS_POLL_MS,
  type Conversation,
  type ConversationsAnswer,
} from '@/lib/conversations';

// The inbox of the logged-in user, asked again while the screen is in front. A failed refresh keeps
// the rows shown. Every hook is called on its own line (React Compiler).
export function useConversations() {
  const [items, setItems] = useState<Conversation[] | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  // Restarted by "Réessayer".
  const running = useRef<ReturnType<typeof createPoller> | null>(null);

  useFocusEffect(
    useCallback(() => {
      const poller = createPoller(async (signal) => {
        try {
          const answer = await api.get<ConversationsAnswer>(CONVERSATIONS_PATH, { signal });
          setItems(answer.items);
          setErrorCode(null);
        } catch (error) {
          setErrorCode(error instanceof ApiError ? error.code : 'UNKNOWN');
        }
      }, CONVERSATIONS_POLL_MS);
      running.current = poller;
      poller.start();
      return poller.stop;
    }, []),
  );

  const retry = useCallback(() => {
    setErrorCode(null);
    running.current?.start();
  }, []);

  return { items, errorCode, retry };
}
