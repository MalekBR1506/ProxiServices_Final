import {
  CALENDAR_SECTIONS,
  calendarTabTexts,
  providerTabTitles,
} from '@/components/provider/calendar-tab';
import type { AppLocale } from '@/lib/locale';

// The texts that tie the two sections of the Calendrier tab together, and the five tabs of a provider.

const LOCALES: AppLocale[] = ['fr', 'en', 'ar'];

describe('the Calendrier tab', () => {
  it('has two sections: the agenda and the availability', () => {
    expect(CALENDAR_SECTIONS).toEqual(['agenda', 'availability']);
  });

  it.each(LOCALES)('has every text in %s, and none empty', (locale) => {
    const texts = calendarTabTexts(locale);
    for (const value of Object.values(texts)) expect(value.trim()).not.toBe('');
  });

  it('names the sections Agenda and Disponibilités in French', () => {
    const fr = calendarTabTexts('fr');
    expect([fr.agenda, fr.availability]).toEqual(['Agenda', 'Disponibilités']);
  });

  it('writes the Arabic texts in Arabic letters', () => {
    const ar = calendarTabTexts('ar');
    for (const value of Object.values(ar)) expect(value).toMatch(/[\u0600-\u06FF]/);
  });

  it('follows the language of the app by default', () => {
    expect(calendarTabTexts()).toEqual(calendarTabTexts('fr'));
  });
});

describe('the tabs of a provider', () => {
  it.each(LOCALES)('has the same five tabs in %s, with no agenda tab', (locale) => {
    const titles = providerTabTitles(locale);
    expect(Object.keys(titles)).toEqual(['requests', 'calendar', 'services', 'alerts', 'account']);
    expect(titles).not.toHaveProperty('agenda');
    for (const value of Object.values(titles)) expect(value.trim()).not.toBe('');
  });

  it('keeps the French titles of the tab bar', () => {
    expect(providerTabTitles('fr')).toEqual({
      requests: 'Demandes',
      calendar: 'Calendrier',
      services: 'Services',
      alerts: 'Alertes',
      account: 'Profil',
    });
  });
});
