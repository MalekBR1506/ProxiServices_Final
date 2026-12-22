import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/lib/api';
import {
  assistantMessage,
  cleanMessage,
  conversationAfterError,
  sendChatMessage,
  userMessage,
  type ChatMessage,
} from '@/lib/chatbot';

// The state of the chat screen: the bubbles, the conversation id, the message being sent and the last
// error. At most ONE message is sent at a time. A message that failed stays in the list: "Réessayer"
// sends the same text again. The conversation lives in memory (it starts again when the screen closes).
export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  // The code of the ApiError of the last failed message, or null.
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const conversationId = useRef<string | null>(null);
  const counter = useRef(0);
  // The text of the message that failed, to send it again.
  const failedText = useRef<string | null>(null);
  const busy = useRef(false);
  const controller = useRef<AbortController | null>(null);

  // A call that is still running when the screen closes is cancelled.
  useEffect(() => {
    return () => controller.current?.abort();
  }, []);

  const nextId = useCallback(() => {
    counter.current += 1;
    return `m${counter.current}`;
  }, []);

  const deliver = useCallback(
    async (text: string) => {
      busy.current = true;
      setSending(true);
      setErrorCode(null);
      failedText.current = null;
      const request = new AbortController();
      controller.current = request;
      try {
        const answer = await sendChatMessage(text, conversationId.current, request.signal);
        conversationId.current = answer.conversationId;
        setMessages((current) => [...current, assistantMessage(nextId(), answer)]);
      } catch (error) {
        if (request.signal.aborted) return;
        const code = error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
        conversationId.current = conversationAfterError(code, conversationId.current);
        failedText.current = text;
        setErrorCode(code);
      } finally {
        busy.current = false;
        if (!request.signal.aborted) setSending(false);
      }
    },
    [nextId],
  );

  // Adds the bubble of the user, then asks the assistant. Returns false when nothing was sent (empty
  // text, or a message is already on its way).
  const send = useCallback(
    (text: string): boolean => {
      const clean = cleanMessage(text);
      if (clean === null || busy.current) return false;
      setMessages((current) => [...current, userMessage(nextId(), clean)]);
      void deliver(clean);
      return true;
    },
    [deliver, nextId],
  );

  const retry = useCallback(() => {
    const text = failedText.current;
    if (text === null || busy.current) return;
    void deliver(text);
  }, [deliver]);

  return { messages, sending, errorCode, send, retry };
}
