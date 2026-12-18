import type { AppLocale } from '@/lib/locale';

import { ADDRESS_MIN, DESCRIPTION_MIN, type BookingError, type Time } from './form';

// Texts of the booking screen in the three languages of the app, like the provider page. When i18n
// lands, each entry becomes a key in fr.json, ar.json, en.json. The Arabic texts should be read by a
// native speaker before release.

export type BookingStrings = {
  title: (firstName: string) => string;
  service: string;
  servicePlaceholder: string;
  noService: string;
  day: string;
  dayPlaceholder: string;
  time: string;
  timePlaceholder: string;
  done: string;
  address: string;
  addressPlaceholder: string;
  description: string;
  descriptionPlaceholder: string;
  confirm: string;
  // Until step 2 sends the booking.
  notSentYet: string;
  close: string;
  notClientTitle: string;
  notClientMessage: string;
  errors: {
    day: string;
    time: string;
    past: string;
    address: Record<'required' | 'tooShort' | 'tooLong', string>;
    description: Record<'required' | 'tooShort' | 'tooLong', string>;
  };
};

export const bookingStringsByLocale: Record<AppLocale, BookingStrings> = {
  fr: {
    title: (name) => `Réserver ${name}`,
    service: 'Service',
    servicePlaceholder: 'Choisir un service',
    noService: 'Aucun service précis',
    day: 'Quel jour ?',
    dayPlaceholder: 'Choisir la date',
    time: 'À quelle heure ?',
    timePlaceholder: 'Choisir l’heure',
    done: 'OK',
    address: 'Adresse',
    addressPlaceholder: 'Rue, numéro, ville',
    description: 'Décrivez le problème',
    descriptionPlaceholder: 'Ex. : fuite au chauffe-eau, la vanne est fermée.',
    confirm: 'Confirmer',
    notSentYet: 'Formulaire complet. L’envoi arrive à l’étape suivante.',
    close: 'Fermer',
    notClientTitle: 'Réservation réservée aux clients',
    notClientMessage: 'Connectez-vous avec un compte client pour réserver.',
    errors: {
      day: 'Choisissez une date',
      time: 'Choisissez une heure',
      past: 'Choisissez une heure à venir',
      address: {
        required: 'Entrez votre adresse',
        tooShort: `Au moins ${ADDRESS_MIN} caractères`,
        tooLong: 'Adresse trop longue',
      },
      description: {
        required: 'Décrivez le problème',
        tooShort: `Au moins ${DESCRIPTION_MIN} caractères`,
        tooLong: 'Description trop longue',
      },
    },
  },
  ar: {
    title: (name) => `احجز ${name}`,
    service: 'الخدمة',
    servicePlaceholder: 'اختر خدمة',
    noService: 'دون خدمة محددة',
    day: 'في أي يوم؟',
    dayPlaceholder: 'اختر التاريخ',
    time: 'في أي ساعة؟',
    timePlaceholder: 'اختر الساعة',
    done: 'تم',
    address: 'العنوان',
    addressPlaceholder: 'النهج، الرقم، المدينة',
    description: 'صف المشكلة',
    descriptionPlaceholder: 'مثال: تسرب في سخان الماء، الصمام مغلق.',
    confirm: 'تأكيد',
    notSentYet: 'الاستمارة مكتملة. الإرسال يأتي في الخطوة التالية.',
    close: 'إغلاق',
    notClientTitle: 'الحجز للحرفاء فقط',
    notClientMessage: 'سجّل الدخول بحساب حريف للحجز.',
    errors: {
      day: 'اختر تاريخًا',
      time: 'اختر ساعة',
      past: 'اختر وقتًا قادمًا',
      address: {
        required: 'أدخل عنوانك',
        tooShort: `${ADDRESS_MIN} أحرف على الأقل`,
        tooLong: 'العنوان طويل جدًا',
      },
      description: {
        required: 'صف المشكلة',
        tooShort: `${DESCRIPTION_MIN} أحرف على الأقل`,
        tooLong: 'الوصف طويل جدًا',
      },
    },
  },
  en: {
    title: (name) => `Book ${name}`,
    service: 'Service',
    servicePlaceholder: 'Choose a service',
    noService: 'No specific service',
    day: 'Which day?',
    dayPlaceholder: 'Choose the date',
    time: 'What time?',
    timePlaceholder: 'Choose the time',
    done: 'OK',
    address: 'Address',
    addressPlaceholder: 'Street, number, town',
    description: 'Describe the problem',
    descriptionPlaceholder: 'E.g. the water heater leaks, the valve is closed.',
    confirm: 'Confirm',
    notSentYet: 'The form is complete. Sending comes in the next step.',
    close: 'Close',
    notClientTitle: 'Booking is for clients',
    notClientMessage: 'Log in with a client account to book.',
    errors: {
      day: 'Choose a date',
      time: 'Choose a time',
      past: 'Choose a time in the future',
      address: {
        required: 'Enter your address',
        tooShort: `At least ${ADDRESS_MIN} characters`,
        tooLong: 'The address is too long',
      },
      description: {
        required: 'Describe the problem',
        tooShort: `At least ${DESCRIPTION_MIN} characters`,
        tooLong: 'The description is too long',
      },
    },
  },
};

export function errorText(
  strings: BookingStrings,
  field: 'day' | 'time' | 'address' | 'description',
  error: BookingError | undefined,
): string | undefined {
  if (!error) return undefined;
  if (field === 'day') return strings.errors.day;
  if (field === 'time') return error === 'past' ? strings.errors.past : strings.errors.time;
  return error === 'past' ? undefined : strings.errors[field][error];
}

const DATE_TAGS: Record<AppLocale, string> = { fr: 'fr-TN', ar: 'ar-TN', en: 'en-GB' };

// "ven. 4 déc." in the language of the app.
export function formatDay(day: Date, locale: AppLocale): string {
  return new Intl.DateTimeFormat(DATE_TAGS[locale], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(day);
}

// "09:30", 24 hours in every language.
export function formatTime({ hours, minutes }: Time): string {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
