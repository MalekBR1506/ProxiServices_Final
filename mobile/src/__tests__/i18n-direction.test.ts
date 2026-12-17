import { applyDirectionAndReload, isRtlLanguage, needsReload } from '@/i18n/direction';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

describe('needsReload', () => {
  it('French <-> English: no reload', () => {
    expect(needsReload('fr', 'en')).toBe(false);
    expect(needsReload('en', 'fr')).toBe(false);
  });

  it('French or English -> Arabic: reload', () => {
    expect(needsReload('fr', 'ar')).toBe(true);
    expect(needsReload('en', 'ar')).toBe(true);
  });

  it('Arabic -> French or English: reload', () => {
    expect(needsReload('ar', 'fr')).toBe(true);
    expect(needsReload('ar', 'en')).toBe(true);
  });

  it('the same language: no reload', () => {
    for (const language of ['fr', 'en', 'ar'] as const) {
      expect(needsReload(language, language)).toBe(false);
    }
  });
});

describe('isRtlLanguage', () => {
  it('only Arabic is right to left', () => {
    expect(isRtlLanguage('ar')).toBe(true);
    expect(isRtlLanguage('fr')).toBe(false);
    expect(isRtlLanguage('en')).toBe(false);
  });
});

describe('applyDirectionAndReload', () => {
  const deps = (reload: () => Promise<void>) => ({
    i18nManager: { allowRTL: jest.fn(), forceRTL: jest.fn() },
    reload: jest.fn(reload),
  });

  it('to Arabic: allows and forces RTL, then reloads', async () => {
    const d = deps(async () => undefined);

    await expect(applyDirectionAndReload('ar', d)).resolves.toBe('reloading');
    expect(d.i18nManager.allowRTL).toHaveBeenCalledWith(true);
    expect(d.i18nManager.forceRTL).toHaveBeenCalledWith(true);
    expect(d.reload).toHaveBeenCalledTimes(1);
  });

  it('to French or English: allows RTL but forces LTR, then reloads', async () => {
    for (const language of ['fr', 'en'] as const) {
      const d = deps(async () => undefined);

      await expect(applyDirectionAndReload(language, d)).resolves.toBe('reloading');
      expect(d.i18nManager.allowRTL).toHaveBeenCalledWith(true);
      expect(d.i18nManager.forceRTL).toHaveBeenCalledWith(false);
    }
  });

  it('does not crash when the reload is not available: asks for a manual restart', async () => {
    const d = deps(async () => {
      throw new Error('reload is not available');
    });

    await expect(applyDirectionAndReload('ar', d)).resolves.toBe('restart-needed');
  });

  it('does not crash when React Native refuses the direction', async () => {
    const d = deps(async () => undefined);
    d.i18nManager.forceRTL.mockImplementation(() => {
      throw new Error('no native module');
    });

    await expect(applyDirectionAndReload('ar', d)).resolves.toBe('restart-needed');
    expect(d.reload).not.toHaveBeenCalled();
  });
});

describe('the restart texts', () => {
  it('exist in the three dictionaries, in Arabic for ar.json', () => {
    for (const dictionary of [fr, en, ar]) {
      for (const key of [
        'rtlTitle',
        'rtlMessage',
        'rtlConfirm',
        'cancel',
        'restartManually',
      ] as const) {
        expect(dictionary.language[key].trim()).not.toBe('');
      }
    }
    expect(ar.language.rtlMessage).toMatch(/[؀-ۿ]/);
  });
});
