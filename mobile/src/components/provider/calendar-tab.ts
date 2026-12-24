import { getAppLocale, type AppLocale } from '@/lib/locale';

// The texts of the Calendrier tab of a provider that tie its two sections together (the switch
// Agenda / Disponibilités, the tab titles of the provider). They follow the language of the app
// (lib/locale.ts). The Arabic texts should be read by a native speaker before release.

type Texts = {
  switchLabel: string;
  agenda: string;
  availability: string;
};

const texts: Record<AppLocale, Texts> = {
  fr: { switchLabel: 'Section du calendrier', agenda: 'Agenda', availability: 'Disponibilités' },
  en: { switchLabel: 'Calendar section', agenda: 'Agenda', availability: 'Availability' },
  ar: { switchLabel: 'قسم التقويم', agenda: 'الأجندة', availability: 'أوقات العمل' },
};

export function calendarTabTexts(locale: AppLocale = getAppLocale()): Texts {
  return texts[locale];
}

export type CalendarSection = 'agenda' | 'availability';

export const CALENDAR_SECTIONS: readonly CalendarSection[] = ['agenda', 'availability'];

// The tabs of a provider, in the three languages of the app. Five tabs: the agenda is a section of the
// Calendrier tab, not a tab of its own.
export type ProviderTabKey = 'requests' | 'calendar' | 'services' | 'alerts' | 'account';

const tabTitles: Record<AppLocale, Record<ProviderTabKey, string>> = {
  fr: {
    requests: 'Demandes',
    calendar: 'Calendrier',
    services: 'Services',
    alerts: 'Alertes',
    account: 'Profil',
  },
  en: {
    requests: 'Requests',
    calendar: 'Calendar',
    services: 'Services',
    alerts: 'Alerts',
    account: 'Profile',
  },
  ar: {
    requests: 'الطلبات',
    calendar: 'التقويم',
    services: 'الخدمات',
    alerts: 'التنبيهات',
    account: 'الملف الشخصي',
  },
};

export function providerTabTitles(
  locale: AppLocale = getAppLocale(),
): Record<ProviderTabKey, string> {
  return tabTitles[locale];
}
