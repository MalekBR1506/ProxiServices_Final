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
import {
  needBody,
  offersSaveNeed,
  saveNeed as postNeed,
  type SaveNeedState,
} from '@/lib/need-save';
import { flagBody, sendFlag, type FlagAnswerState, type FlagReasonValue } from '@/lib/flag-answer';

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
  // "Enregistrer ma demande": the state of the button of each assistant message, by message id.
  const [needStates, setNeedStates] = useState<Record<string, SaveNeedState>>({});
  const savingNeeds = useRef(new Set<string>());
  // "Signaler cette réponse": the state of the flag of each assistant message, by message id.
  const [flagStates, setFlagStates] = useState<Record<string, FlagAnswerState>>({});
  const flagging = useRef(new Set<string>());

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
        setMessages((current) => [...current, assistantMessage(nextId(), answer, text)]);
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

  // Saves the need offered by a message. One request per message at a time; a saved message is never
  // saved twice, a failed one can be tried again.
  const saveNeed = useCallback((message: ChatMessage) => {
    if (!offersSaveNeed(message) || savingNeeds.current.has(message.id)) return;
    const body = needBody(message);
    if (body === null) return;
    savingNeeds.current.add(message.id);
    setNeedStates((current) => ({ ...current, [message.id]: 'sending' }));
    postNeed(body).then(
      () => setNeedStates((current) => ({ ...current, [message.id]: 'saved' })),
      () => {
        savingNeeds.current.delete(message.id);
        setNeedStates((current) => ({ ...current, [message.id]: 'error' }));
      },
    );
  }, []);

  // Flags an answer of the assistant. One request per message at a time; a flagged answer is never
  // flagged twice, a failed flag can be tried again.
  const flagAnswer = useCallback((message: ChatMessage, reason: FlagReasonValue) => {
    const body = flagBody(message, reason);
    if (body === null || flagging.current.has(message.id)) return;
    flagging.current.add(message.id);
    setFlagStates((current) => ({ ...current, [message.id]: 'sending' }));
    sendFlag(body).then(
      () => setFlagStates((current) => ({ ...current, [message.id]: 'flagged' })),
      () => {
        flagging.current.delete(message.id);
        setFlagStates((current) => ({ ...current, [message.id]: 'error' }));
      },
    );
  }, []);

  return {
    messages,
    sending,
    errorCode,
    send,
    retry,
    needStates,
    saveNeed,
    flagStates,
    flagAnswer,
  };
}
