import type { ChatMessage, ChatProvider } from '@/lib/chatbot';

// "Open prefilled booking from chat" (M10): the answer `open_booking` carries `providerId`, `category` and
// `summary`; a tap on a provider card opens the same screen for that provider. The booking screen is
// app/(app)/booking/new.tsx: params providerId (required), category, description, scheduledAt, serviceId.
// Pure rules here, tested alone (__tests__/chat-booking.test.ts).

// The booking screen refuses a description shorter than this (components/booking/form.ts).
export const BOOKING_DESCRIPTION_MIN = 10;
export const BOOKING_DESCRIPTION_MAX = 1000;

export type BookingParams = {
  providerId: string;
  category?: string;
  description?: string;
};

export type BookingHref = { pathname: '/booking/new'; params: BookingParams };

// The description to prefill: the one line of the assistant about the problem (`summary`), else what the
// client wrote, else nothing (the client types it). Never longer than the form accepts.
export function bookingDescription(message: ChatMessage): string {
  const summary = message.answer?.summary?.trim() ?? '';
  if (summary !== '') return summary.slice(0, BOOKING_DESCRIPTION_MAX);
  const asked = message.asked?.trim() ?? '';
  return asked.length >= BOOKING_DESCRIPTION_MIN ? asked.slice(0, BOOKING_DESCRIPTION_MAX) : '';
}

// The href of the booking screen for a provider, with the category and the description of the message.
// The empty values are left out, so the form starts empty rather than with "undefined".
export function bookingHref(providerId: string, message: ChatMessage): BookingHref {
  const params: BookingParams = { providerId };
  const category = message.answer?.category;
  if (typeof category === 'string' && category !== '') params.category = category;
  const description = bookingDescription(message);
  if (description !== '') params.description = description;
  return { pathname: '/booking/new', params };
}

// The button under an `open_booking` answer: only an assistant answer with that action AND the id of the
// provider (a server that sent none, or an older one, shows no button).
export function openBookingHref(message: ChatMessage): BookingHref | null {
  if (message.role !== 'assistant') return null;
  const answer = message.answer;
  if (answer?.action !== 'open_booking') return null;
  const providerId = answer.providerId;
  if (typeof providerId !== 'string' || providerId === '') return null;
  return bookingHref(providerId, message);
}

// The tap on a card of the list: the same screen for that provider.
export function cardBookingHref(provider: ChatProvider, message: ChatMessage): BookingHref {
  return bookingHref(provider.id, message);
}
