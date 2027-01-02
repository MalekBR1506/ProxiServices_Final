import * as SecureStore from 'expo-secure-store';

import {
  isLastSlide,
  LAST_SLIDE,
  moveTo,
  pageLabel,
  SLIDE_COUNT,
  swipeStep,
  SWIPE_DISTANCE,
  welcomeSlide,
  welcomeStrings,
} from '@/components/auth/welcome';
import { authStrings } from '@/components/auth/strings';
import i18n from '@/i18n';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import { firstScreen, hasSeenWelcome, markWelcomeSeen, WELCOME_SEEN_KEY } from '@/lib/welcome';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const store = jest.mocked(SecureStore);

afterEach(async () => {
  jest.resetAllMocks();
  await i18n.changeLanguage('fr');
});

describe('first launch and later launches', () => {
  it('the first launch (nothing saved) opens the welcome slides', async () => {
    store.getItemAsync.mockResolvedValue(null);

    const seen = await hasSeenWelcome();

    expect(store.getItemAsync).toHaveBeenCalledWith(WELCOME_SEEN_KEY);
    expect(seen).toBe(false);
    expect(firstScreen(seen)).toBe('/welcome');
  });

  it('a later launch (flag saved) opens the login', async () => {
    store.getItemAsync.mockResolvedValue('1');

    const seen = await hasSeenWelcome();

    expect(seen).toBe(true);
    expect(firstScreen(seen)).toBe('/login');
  });

  it('a damaged value counts as the first launch, only "1" counts as seen', async () => {
    store.getItemAsync.mockResolvedValue('yes');
    expect(await hasSeenWelcome()).toBe(false);
  });

  it('a phone that can not be read opens the login: nobody is stuck on the slides', async () => {
    store.getItemAsync.mockRejectedValue(new Error('locked'));
    expect(await hasSeenWelcome()).toBe(true);
  });

  it('saves the flag once, and says when it could not', async () => {
    store.setItemAsync.mockResolvedValue(undefined);
    expect(await markWelcomeSeen()).toBe(true);
    expect(store.setItemAsync).toHaveBeenCalledWith(WELCOME_SEEN_KEY, '1');

    store.setItemAsync.mockRejectedValue(new Error('full'));
    expect(await markWelcomeSeen()).toBe(false);
  });
});

describe('the swipe', () => {
  it('goes forward on a left swipe in French and English, and on a right swipe in Arabic', () => {
    expect(swipeStep(-SWIPE_DISTANCE - 1, false)).toBe(1);
    expect(swipeStep(SWIPE_DISTANCE + 1, false)).toBe(-1);
    expect(swipeStep(SWIPE_DISTANCE + 1, true)).toBe(1);
    expect(swipeStep(-SWIPE_DISTANCE - 1, true)).toBe(-1);
  });

  it('ignores a move shorter than the limit', () => {
    expect(swipeStep(SWIPE_DISTANCE - 1, false)).toBe(0);
    expect(swipeStep(-(SWIPE_DISTANCE - 1), true)).toBe(0);
  });

  it('never leaves the slides', () => {
    expect(moveTo(0, -1)).toBe(0);
    expect(moveTo(0, 1)).toBe(1);
    expect(moveTo(SLIDE_COUNT - 1, 1)).toBe(SLIDE_COUNT - 1);
    expect(isLastSlide(SLIDE_COUNT - 2)).toBe(false);
    expect(isLastSlide(SLIDE_COUNT - 1)).toBe(true);
  });

  it('"Passer" lands on the last slide, the account choice', () => {
    expect(LAST_SLIDE).toBe(SLIDE_COUNT - 1);
    expect(isLastSlide(LAST_SLIDE)).toBe(true);
  });
});

describe('the texts', () => {
  it('French is the reference: three slides, Passer and Suivant', () => {
    expect(welcomeStrings.skip).toBe('Passer');
    expect(welcomeStrings.next).toBe('Suivant');
    expect(welcomeSlide(0).title).toBe('Trouvez un artisan près de chez vous');
    expect(welcomeSlide(1).title).toBe('Réservez et suivez votre demande');
    expect(welcomeSlide(2).title).toBe('Notez et partagez avec photos');
    expect(pageLabel(1)).toBe('Page 2 sur 3');
  });

  it('the account choice and the way back links are in the three languages', async () => {
    expect(welcomeStrings.haveAccount).toBe("J'ai déjà un compte");
    expect(welcomeStrings.createAccount).toBe('Créer un compte');
    expect(authStrings.registerHaveAccount).toBe('Déjà un compte ?');
    expect(authStrings.registerLogin).toBe('Se connecter');
    expect(authStrings.loginNoAccount).toBe('Pas encore de compte ?');

    await i18n.changeLanguage('en');
    expect(welcomeStrings.haveAccount).toBe('I already have an account');
    expect(authStrings.registerLogin).toBe('Log in');
    await i18n.changeLanguage('ar');
    expect(welcomeStrings.createAccount).toBe('إنشاء حساب');
    expect(authStrings.registerHaveAccount).toBe('لديك حساب بالفعل؟');

    expect(Object.keys(ar.auth)).toEqual(expect.arrayContaining(['registerHaveAccount']));
    expect(Object.keys(en.auth)).toEqual(expect.arrayContaining(['registerLogin']));
  });

  it('follows the language, and all three dictionaries have the same keys', async () => {
    await i18n.changeLanguage('en');
    expect(welcomeStrings.skip).toBe('Skip');
    expect(pageLabel(0)).toBe('Page 1 of 3');
    await i18n.changeLanguage('ar');
    expect(welcomeStrings.skip).toBe('تخطي');

    expect(Object.keys(en.welcome).sort()).toEqual(Object.keys(fr.welcome).sort());
    expect(Object.keys(ar.welcome).sort()).toEqual(Object.keys(fr.welcome).sort());
    for (let index = 0; index < SLIDE_COUNT; index += 1) {
      expect(welcomeSlide(index).text.length).toBeGreaterThan(10);
    }
  });
});
