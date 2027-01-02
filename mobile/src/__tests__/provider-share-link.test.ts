import {
  MY_SHARE_PATH,
  readReferralCount,
  readSharedProviderId,
  readShareSlug,
  referralText,
  shareLinkContent,
  sharedProviderPath,
  shareLinkStrings,
  sharePath,
} from '@/components/provider/share-link';
import type { AppLocale } from '@/lib/locale';

const LOCALES: AppLocale[] = ['fr', 'ar', 'en'];

describe('the answer of GET /api/provider/share', () => {
  it('reads the slug and the count', () => {
    const body = { share: { slug: 'sami-trabelsi-k3x9', referralCount: 3 } };
    expect(MY_SHARE_PATH).toBe('/api/provider/share');
    expect(readShareSlug(body)).toBe('sami-trabelsi-k3x9');
    expect(readReferralCount(body)).toBe(3);
  });

  it('refuses a slug a link can not have', () => {
    for (const slug of ['Sami', 'sami trabelsi', 'a/b', '', 'x'.repeat(65), 42, null]) {
      expect(readShareSlug({ share: { slug } })).toBeNull();
    }
    expect(readShareSlug(null)).toBeNull();
    expect(readShareSlug({})).toBeNull();
    expect(readShareSlug({ share: 'sami' })).toBeNull();
  });

  it('hides the count when it is missing or not a whole number of 0 or more', () => {
    expect(readReferralCount({ share: { slug: 'sami-k3x9', referralCount: 0 } })).toBe(0);
    for (const count of [undefined, -1, 1.5, '3', null, Number.NaN]) {
      expect(readReferralCount({ share: { slug: 'sami-k3x9', referralCount: count } })).toBeNull();
    }
    expect(readReferralCount(null)).toBeNull();
  });
});

describe('the paths of a link', () => {
  it('opens /p/<slug> in the app and asks /api/share/<slug> on the server', () => {
    expect(sharePath('sami-trabelsi-k3x9')).toBe('/p/sami-trabelsi-k3x9');
    expect(sharedProviderPath('sami-trabelsi-k3x9')).toBe('/api/share/sami-trabelsi-k3x9');
  });

  it('escapes anything odd that comes from a link', () => {
    expect(sharedProviderPath('a/../b')).toBe('/api/share/a%2F..%2Fb');
  });

  it('reads the provider of the answer', () => {
    expect(readSharedProviderId({ providerId: 'p-1', counted: true })).toBe('p-1');
    expect(readSharedProviderId({ providerId: '' })).toBeNull();
    expect(readSharedProviderId({})).toBeNull();
    expect(readSharedProviderId(null)).toBeNull();
  });
});

describe('the count of clients on the card', () => {
  it('reads well in French', () => {
    const texts = shareLinkStrings.fr;
    expect(referralText(0, 'fr', texts)).toBe('Aucun client n’est encore venu par votre lien.');
    expect(referralText(1, 'fr', texts)).toBe('1 client est venu par votre lien.');
    expect(referralText(2, 'fr', texts)).toBe('2 clients sont venus par votre lien.');
    expect(referralText(12, 'fr', texts)).toBe('12 clients sont venus par votre lien.');
  });

  it('reads well in English', () => {
    const texts = shareLinkStrings.en;
    expect(referralText(0, 'en', texts)).toBe('No client has come through your link yet.');
    expect(referralText(1, 'en', texts)).toBe('1 client came through your link.');
    expect(referralText(5, 'en', texts)).toBe('5 clients came through your link.');
  });

  it('uses the Arabic plural forms, with Latin digits', () => {
    const texts = shareLinkStrings.ar;
    expect(referralText(0, 'ar', texts)).toBe('لم يأتِ أي حريف عبر رابطك بعد.');
    expect(referralText(1, 'ar', texts)).toBe('جاء حريف واحد عبر رابطك.');
    expect(referralText(2, 'ar', texts)).toBe('جاء حريفان عبر رابطك.');
    expect(referralText(3, 'ar', texts)).toBe('جاء 3 حرفاء عبر رابطك.');
    expect(referralText(11, 'ar', texts)).toBe('جاء 11 حريفًا عبر رابطك.');
    expect(referralText(103, 'ar', texts)).toBe('جاء 103 حرفاء عبر رابطك.');
  });
});

describe('the texts of the share link', () => {
  it('has every text in the three languages', () => {
    const keys = Object.keys(shareLinkStrings.fr).sort();
    for (const locale of LOCALES) {
      const texts = shareLinkStrings[locale];
      expect(Object.keys(texts).sort()).toEqual(keys);
      for (const [key, value] of Object.entries(texts)) {
        const values = typeof value === 'string' ? [value] : Object.values(value);
        for (const text of values) expect(`${key}: ${text.trim()}`).not.toBe(`${key}: `);
      }
    }
  });

  it('writes the Arabic texts in Arabic letters', () => {
    const arabic = /[\u0600-\u06ff]/;
    for (const value of Object.values(shareLinkStrings.ar)) {
      const values = typeof value === 'string' ? [value] : Object.values(value);
      for (const text of values) expect(text).toMatch(arabic);
    }
  });

  it('puts the link in the message of the share sheet, with no product name', () => {
    for (const locale of LOCALES) {
      const content = shareLinkContent('exp://host/--/p/sami-k3x9', shareLinkStrings[locale]);
      expect(content.message).toContain('exp://host/--/p/sami-k3x9');
      expect(content.message).not.toMatch(/depanini|proxiservice/i);
      expect(content.title).toBe(shareLinkStrings[locale].title);
    }
  });
});
