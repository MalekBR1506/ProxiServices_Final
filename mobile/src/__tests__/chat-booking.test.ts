import { assistantMessage, userMessage, type ChatAnswer, type ChatProvider } from '@/lib/chatbot';
import {
  BOOKING_DESCRIPTION_MAX,
  bookingDescription,
  bookingHref,
  cardBookingHref,
  openBookingHref,
} from '@/lib/chat-booking';

function answer(overrides: Partial<ChatAnswer> = {}): ChatAnswer {
  return {
    conversationId: 'c1',
    messageId: 'msg1',
    reply: 'Très bien, je vous ouvre la réservation.',
    category: 'plumbing',
    urgency: 'normal',
    action: 'open_booking',
    language: 'fr',
    quickReplies: [],
    summary: 'Fuite sous l’évier de la cuisine',
    providers: [],
    providerId: 'p42',
    ...overrides,
  };
}

const provider: ChatProvider = {
  id: 'p7',
  name: 'Nour Haddad',
  rating: 4.9,
  reviewCount: 12,
  distanceKm: 1.9,
  priceMin: 40,
};

describe('openBookingHref (the button under an open_booking answer)', () => {
  it('opens the booking screen for the provider with the category and the description', () => {
    const message = assistantMessage('m2', answer(), 'je veux réserver un plombier');
    expect(openBookingHref(message)).toEqual({
      pathname: '/booking/new',
      params: {
        providerId: 'p42',
        category: 'plumbing',
        description: 'Fuite sous l’évier de la cuisine',
      },
    });
  });

  it('has no button for another action', () => {
    for (const action of ['ask_more', 'suggest_providers', 'answer', 'offer_save_need'] as const) {
      expect(openBookingHref(assistantMessage('m2', answer({ action }), 'x'))).toBeNull();
    }
  });

  it('has no button without a provider id', () => {
    expect(openBookingHref(assistantMessage('m2', answer({ providerId: null }), 'x'))).toBeNull();
    expect(
      openBookingHref(assistantMessage('m2', answer({ providerId: undefined }), 'x')),
    ).toBeNull();
    expect(openBookingHref(assistantMessage('m2', answer({ providerId: '' }), 'x'))).toBeNull();
  });

  it('has no button on a bubble of the user', () => {
    expect(openBookingHref(userMessage('m1', 'réserver'))).toBeNull();
  });
});

describe('bookingDescription', () => {
  it('prefers the one line of the assistant', () => {
    expect(bookingDescription(assistantMessage('m2', answer(), 'il y a une fuite chez moi'))).toBe(
      'Fuite sous l’évier de la cuisine',
    );
  });

  it('uses what the client wrote when there is no summary', () => {
    const message = assistantMessage(
      'm2',
      answer({ summary: null }),
      '  il y a une fuite chez moi ',
    );
    expect(bookingDescription(message)).toBe('il y a une fuite chez moi');
  });

  it('is empty when the client text is too short for the form (10 characters)', () => {
    expect(bookingDescription(assistantMessage('m2', answer({ summary: null }), 'réserver'))).toBe(
      '',
    );
  });

  it('is never longer than the form accepts', () => {
    const long = assistantMessage('m2', answer({ summary: null }), 'a'.repeat(2000));
    expect(bookingDescription(long)).toHaveLength(BOOKING_DESCRIPTION_MAX);
  });
});

describe('cardBookingHref (the tap on a provider card)', () => {
  it('opens the same screen for the provider of the card', () => {
    const message = assistantMessage(
      'm2',
      answer({ action: 'suggest_providers', providerId: null, providers: [provider] }),
      'fuite',
    );
    expect(cardBookingHref(provider, message)).toEqual({
      pathname: '/booking/new',
      params: {
        providerId: 'p7',
        category: 'plumbing',
        description: 'Fuite sous l’évier de la cuisine',
      },
    });
  });

  it('leaves out the category and the description that are not there', () => {
    const message = assistantMessage('m2', answer({ category: null, summary: null }), 'ok');
    expect(bookingHref('p7', message)).toEqual({
      pathname: '/booking/new',
      params: { providerId: 'p7' },
    });
  });
});
