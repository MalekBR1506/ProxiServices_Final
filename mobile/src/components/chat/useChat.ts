import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  appendMessages,
  bookingPath,
  createPoller,
  hasUnreadFrom,
  messagesPath,
  messageToSend,
  readMessagesPath,
  shouldPingTyping,
  typingPath,
  type ChatBooking,
  type ChatMessage,
  type LastSeen,
  type MessagesAnswer,
} from '@/lib/chat';
import { chatRead } from '@/lib/chat-unread';

type ChatState = {
  // 'loading': first load. 'ready': the conversation. 'error': the load failed.
  status: 'loading' | 'ready' | 'error';
  booking: ChatBooking | null;
  messages: ChatMessage[];
  canSend: boolean;
  lastSeen: LastSeen | null;
  typing: boolean;
  errorCode: string;
};

const INITIAL: ChatState = {
  status: 'loading',
  booking: null,
  messages: [],
  canSend: false,
  lastSeen: null,
  typing: false,
  errorCode: '',
};

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'UNKNOWN');

// The data of the chat screen: the booking (for the name and the banner), its messages, and sending.
// While the screen is in front, the new messages are asked every few seconds.
export function useChat(bookingId: string) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const [state, setState] = useState<ChatState>(INITIAL);
  const [sending, setSending] = useState(false);
  // An answer of another booking, or one that arrives after the screen closed, is dropped.
  const generation = useRef(0);
  const busy = useRef(false);
  // When the server was last told that the user is typing.
  const pingedAt = useRef(0);
  // The last message RECEIVED from a list of the server (not one just sent: a message of the other
  // person written before mine would be skipped). null until the first load succeeded.
  const cursor = useRef<{ after: string | undefined; canSend: boolean } | null>(null);

  // The messages are on the screen: they are read. A failure keeps the badge, nothing else.
  const markRead = useCallback(() => {
    api.post(readMessagesPath(bookingId)).then(
      () => chatRead(bookingId),
      () => {},
    );
  }, [bookingId]);

  const load = useCallback(async () => {
    const mine = ++generation.current;
    try {
      const [{ booking }, answer] = await Promise.all([
        api.get<{ booking: ChatBooking }>(bookingPath(bookingId)),
        api.get<MessagesAnswer>(messagesPath(bookingId)),
      ]);
      if (mine !== generation.current) return;
      cursor.current = { after: answer.items.at(-1)?.id, canSend: answer.canSend };
      setState({
        status: 'ready',
        booking,
        messages: answer.items,
        canSend: answer.canSend,
        lastSeen: answer.lastSeen ?? null,
        typing: answer.typing === true,
        errorCode: '',
      });
      markRead();
    } catch (error) {
      if (mine !== generation.current) return;
      setState({ ...INITIAL, status: 'error', errorCode: codeOf(error) });
    }
  }, [bookingId, markRead]);

  // One check of the automatic refresh.
  const refresh = useCallback(
    async (signal: AbortSignal) => {
      const known = cursor.current;
      if (!known) return;
      const mine = generation.current;
      let answer: MessagesAnswer;
      try {
        answer = await api.get<MessagesAnswer>(messagesPath(bookingId, known.after), { signal });
      } catch (error) {
        // The server does not know the last message any more: ask for the whole list next time.
        if (codeOf(error) === 'VALIDATION_ERROR') known.after = undefined;
        // Without an answer nothing says they are still typing.
        setState((previous) => (previous.typing ? { ...previous, typing: false } : previous));
        return;
      }
      // Accepted, completed or cancelled in the meantime: the banner needs the new status.
      const booking =
        answer.canSend === known.canSend
          ? null
          : (await api.get<{ booking: ChatBooking }>(bookingPath(bookingId), { signal })).booking;
      if (mine !== generation.current || signal.aborted) return;

      cursor.current = {
        after: answer.items.at(-1)?.id ?? known.after,
        canSend: answer.canSend,
      };
      const lastSeen = answer.lastSeen ?? null;
      const typing = answer.typing === true;
      setState((previous) => {
        // Nothing new: no render. A message can be read without any new message.
        const same =
          previous.typing === typing &&
          previous.lastSeen?.id === lastSeen?.id &&
          previous.lastSeen?.readAt === lastSeen?.readAt;
        if (answer.items.length === 0 && !booking && same) return previous;
        return {
          ...previous,
          booking: booking ?? previous.booking,
          canSend: answer.canSend,
          lastSeen,
          typing,
          messages: appendMessages(previous.messages, answer.items),
        };
      });
      if (hasUnreadFrom(answer.items, userId)) markRead();
    },
    [bookingId, userId, markRead],
  );

  // Only while this screen is in front and the app is open.
  useFocusEffect(
    useCallback(() => {
      const poller = createPoller(refresh);
      poller.start();
      const subscription = AppState.addEventListener('change', (next) => {
        if (next === 'active') poller.start();
        else poller.stop();
      });
      return () => {
        subscription.remove();
        poller.stop();
      };
    }, [refresh]),
  );

  useEffect(() => {
    Promise.resolve().then(load);
    return () => {
      generation.current += 1;
      cursor.current = null;
    };
  }, [load]);

  const retry = useCallback(() => {
    cursor.current = null;
    setState(INITIAL);
    void load();
  }, [load]);

  // Sends the draft. null when it was sent; otherwise the code of the error (the draft is kept by
  // the screen). A chat that was closed in the meantime is loaded again, to show why.
  const send = useCallback(
    async (draft: string, replyToId?: string): Promise<string | null> => {
      const text = messageToSend(draft);
      if (text === null || busy.current) return 'IGNORED';
      busy.current = true;
      setSending(true);
      try {
        const { message } = await api.post<{ message: ChatMessage }>(messagesPath(bookingId), {
          text,
          replyToId,
        });
        // The next letter starts a new signal: the server dropped it with the message.
        pingedAt.current = 0;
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

  // Called on each change of the input. A lost signal is not an error: nothing is shown.
  const notifyTyping = useCallback(
    (draft: string) => {
      const now = Date.now();
      if (!shouldPingTyping(draft, pingedAt.current, now)) return;
      pingedAt.current = now;
      api.post(typingPath(bookingId)).catch(() => {});
    },
    [bookingId],
  );

  // "Delete for me": it leaves the screen once the server has hidden it, with the quotes of it.
  const remove = useCallback(
    async (messageId: string): Promise<boolean> => {
      try {
        await api.delete(`${messagesPath(bookingId)}/${encodeURIComponent(messageId)}`);
      } catch {
        return false;
      }
      setState((previous) => ({
        ...previous,
        messages: previous.messages
          .filter((item) => item.id !== messageId)
          .map((item) => (item.replyTo?.id === messageId ? { ...item, replyTo: null } : item)),
      }));
      return true;
    },
    [bookingId],
  );

  return { ...state, sending, send, retry, notifyTyping, remove };
}
