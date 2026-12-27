import { getAppLocale, type AppLocale } from '@/lib/locale';

import type { SettingKey } from './settings';

// The name of the app in the texts, in one place.
export const APP_NAME = 'ProxiService';

export type SettingsStrings = {
  // The row of Profil, and the title of the screen.
  title: string;
  back: string;
  intro: string;
  items: Record<SettingKey, { title: string; description: string }>;
  alwaysSent: string;
  // Shown instead of the switch of a setting that does nothing yet.
  comingSoon: string;
  loading: string;
  errorTitle: string;
  errorMessage: string;
  retry: string;
  saveFailed: string;
};

export const settingsStringsByLocale: Record<AppLocale, SettingsStrings> = {
  fr: {
    title: 'Notifications',
    back: 'Retour',
    intro: 'Choisissez ce que vous voulez recevoir.',
    items: {
      messages: { title: 'Messages', description: 'Les messages de vos discussions.' },
      bookingUpdates: {
        title: 'Mises à jour des réservations',
        description:
          'Travail démarré et terminé. Les demandes, acceptations, refus et annulations sont toujours envoyés.',
      },
      reminders: {
        title: 'Rappels avant le travail',
        description: 'Avant une intervention prévue.',
      },
      tips: {
        title: 'Conseils et nouveautés',
        description: `Astuces et nouvelles de ${APP_NAME}.`,
      },
    },
    alwaysSent:
      'Les avertissements, les suspensions et le suivi des signalements sont toujours envoyés.',
    comingSoon: 'Bientôt',
    loading: 'Chargement des réglages',
    errorTitle: 'Chargement impossible',
    errorMessage: 'Vos réglages n’ont pas pu être chargés.',
    retry: 'Réessayer',
    saveFailed: 'Le réglage n’a pas été enregistré. Réessayez.',
  },
  en: {
    title: 'Notifications',
    back: 'Back',
    intro: 'Choose what you want to receive.',
    items: {
      messages: { title: 'Messages', description: 'The messages of your chats.' },
      bookingUpdates: {
        title: 'Booking updates',
        description:
          'Work started and completed. Requests, acceptances, refusals and cancellations are always sent.',
      },
      reminders: { title: 'Reminders before a job', description: 'Before a planned visit.' },
      tips: { title: 'Tips and news', description: `Advice and news from ${APP_NAME}.` },
    },
    alwaysSent: 'Warnings, suspensions and report updates are always sent.',
    comingSoon: 'Soon',
    loading: 'Loading your settings',
    errorTitle: 'Could not load',
    errorMessage: 'Your settings could not be loaded.',
    retry: 'Try again',
    saveFailed: 'The setting was not saved. Try again.',
  },
  ar: {
    title: 'الإشعارات',
    back: 'رجوع',
    intro: 'اختر ما تريد استلامه.',
    items: {
      messages: { title: 'الرسائل', description: 'رسائل محادثاتك.' },
      bookingUpdates: {
        title: 'تحديثات الحجوزات',
        description: 'بدء العمل وانتهاؤه. تُرسل دائمًا الطلبات والقبول والرفض والإلغاء.',
      },
      reminders: { title: 'تذكيرات قبل العمل', description: 'قبل موعد التدخل.' },
      tips: { title: 'نصائح ومستجدات', description: `نصائح وأخبار من ${APP_NAME}.` },
    },
    alwaysSent: 'تُرسل دائمًا التحذيرات والإيقافات ومتابعة البلاغات.',
    comingSoon: 'قريبًا',
    loading: 'جارٍ تحميل الإعدادات',
    errorTitle: 'تعذّر التحميل',
    errorMessage: 'تعذّر تحميل إعداداتك.',
    retry: 'إعادة المحاولة',
    saveFailed: 'لم يُحفظ الإعداد. أعد المحاولة.',
  },
};

export function getSettingsStrings(locale: AppLocale = getAppLocale()): SettingsStrings {
  return settingsStringsByLocale[locale];
}
