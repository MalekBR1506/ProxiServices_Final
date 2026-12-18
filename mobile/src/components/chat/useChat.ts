import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import {
  appendMessages,
  bookingPath,
  messagesPath,
  messageToSend,
  readMessagesPath,
  type ChatBooking,
  type ChatMessage,
  type MessagesAnswer,
} from '@/lib/chat';
import { chatRead } from '@/lib/chat-unread';

type ChatState = {
  // 'loading': first load. 'ready': the conversation. 'error': the load failed.
  status: 'loading' | 'ready' | 'error';
  booking: ChatBooking | null;
  messages: ChatMessage[];
  canSend: boolean;
  errorCode: string;
};

const INITIAL: ChatState = {
  status: 'loading',
  booking: null,
  messages: [],
  canSend: false,
  errorCode: '',
};

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'UNKNOWN');

// The data of the chat screen: the booking (for the name and the banner), its messages, and sending.
// The automatic refresh comes with I16 step 6.
export function useChat(bookingId: string) {
  const [state, setState] = useState<ChatState>(INITIAL);
  const [sending, setSending] = useState(false);
  // An answer of another booking, or one that arrives after the screen closed, is dropped.
  const generation = useRef(0);
  const busy = useRef(false);

  const load = useCallback(async () => {
    const mine = ++generation.current;
    try {
      const [{ booking }, answer] = await Promise.all([
        api.get<{ booking: ChatBooking }>(bookingPath(bookingId)),
        api.get<MessagesAnswer>(messagesPath(bookingId)),
      ]);
      if (mine !== generation.current) return;
      setState({
        status: 'ready',
        booking,
        messages: answer.items,
        canSend: answer.canSend,
        errorCode: '',
      });
      // The messages are on the screen: they are read. A failure keeps the badge, nothing else.
      api.post(readMessagesPath(bookingId)).then(
        () => chatRead(bookingId),
        () => {},
      );
    } catch (error) {
      if (mine !== generation.current) return;
      setState({ ...INITIAL, status: 'error', errorCode: codeOf(error) });
    }
  }, [bookingId]);

  useEffect(() => {
    Promise.resolve().then(load);
    return () => {
      generation.current += 1;
    };
  }, [load]);

  const retry = useCallback(() => {
    setState(INITIAL);
    void load();
  }, [load]);

  // Sends the draft. null when it was sent; otherwise the code of the error (the draft is kept by
  // the screen). A chat that was closed in the meantime is loaded again, to show why.
  const send = useCallback(
    async (draft: string): Promise<string | null> => {
      const text = messageToSend(draft);
      if (text === null || busy.current) return 'IGNORED';
      busy.current = true;
      setSending(true);
      try {
        const { message } = await api.post<{ message: ChatMessage }>(messagesPath(bookingId), {
          text,
        });
        setState((previous) => ({
          ...previous,
          messages: appendMessages(previous.messages, [message]),
        }));
        return null;
      } catch (error) {
        const code = codeOf(error);
        if (code === 'CHAT_CLOSED') void load();
        return code;
      } finally {
        busy.current = false;
        setSending(false);
      }
    },
    [bookingId, load],
  );

  return { ...state, sending, send, retry };
}
