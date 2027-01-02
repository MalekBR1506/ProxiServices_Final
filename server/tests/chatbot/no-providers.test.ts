import { describe, expect, it } from 'vitest';

import { NO_PROVIDER_REPLY, noProviderReply } from '@/lib/chatbot/no-providers';

describe('noProviderReply', () => {
  it('French and English have their own text, whatever the letters of the reply', () => {
    expect(noProviderReply('fr', 'مرحبا')).toBe(NO_PROVIDER_REPLY.fr);
    expect(noProviderReply('en', 'مرحبا')).toBe(NO_PROVIDER_REPLY.en);
  });

  it('standard Arabic always gets the Arabic text', () => {
    expect(noProviderReply('ar', 'hello')).toBe(NO_PROVIDER_REPLY.derjaArabic);
  });

  it('derja follows the letters of the reply: Arabic letters or Latin letters', () => {
    expect(noProviderReply('derja', 'هذوما البلومبية القريبين منك')).toBe(
      NO_PROVIDER_REPLY.derjaArabic,
    );
    expect(noProviderReply('derja', 'Hethom el plombiers 9rab lik')).toBe(
      NO_PROVIDER_REPLY.derjaLatin,
    );
  });

  it('says that nothing was found, in every language', () => {
    for (const text of Object.values(NO_PROVIDER_REPLY)) expect(text.length).toBeGreaterThan(20);
    expect(NO_PROVIDER_REPLY.derjaArabic).toMatch(/[؀-ۿ]/);
    expect(NO_PROVIDER_REPLY.derjaLatin).not.toMatch(/[؀-ۿ]/);
  });
});
