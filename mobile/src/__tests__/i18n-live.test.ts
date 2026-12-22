import { deleteKeys, deleteStrings } from '@/components/account/strings';
import i18n from '@/i18n';
import { liveTexts, textsWith } from '@/i18n/live';

afterEach(async () => {
  await i18n.changeLanguage('fr');
});

describe('textsWith', () => {
  it('reads every text with the t it is given', () => {
    expect(textsWith(i18n.getFixedT('fr'), deleteKeys).title).toBe('Supprimer mon compte');
    expect(textsWith(i18n.getFixedT('en'), deleteKeys).title).toBe('Delete my account');
    expect(textsWith(i18n.getFixedT('ar'), deleteKeys).title).toBe('حذف حسابي');
  });

  it('fills the placeholders of a key given with its values', () => {
    const texts = textsWith(i18n.getFixedT('en'), {
      ago: ['time.minutesAgo', { count: 5 }],
    } as const);
    expect(texts.ago).toBe('5 min ago');
  });
});

describe('liveTexts', () => {
  it('follows the current language at each read', async () => {
    const texts = liveTexts({ back: 'buttons.back' });
    expect(texts.back).toBe('Retour');
    await i18n.changeLanguage('en');
    expect(texts.back).toBe('Back');
    expect(deleteStrings.erased).toHaveLength(4);
    expect(deleteStrings.erased[3]).toBe('Your notifications');
  });
});
