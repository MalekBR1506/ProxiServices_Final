import type { AppLocale } from '@/lib/locale';

import { ADDRESS_MIN, dayDate, DESCRIPTION_MIN, type BookingError, type Time } from './form';
import type { ServerFieldError, SubmitFailure } from './submit';

// Texts of the booking screen in the three languages of the app, like the provider page. When i18n
// lands, each entry becomes a key in fr.json, ar.json, en.json. The Arabic texts should be read by a
// native speaker before release.

export type BookingStrings = {
  title: (firstName: string) => string;
  service: string;
  servicePlaceholder: string;
  noService: string;
  day: string;
  time: string;
  pickDay: string;
  taken: string;
  invalidSlot: string;
  outOfRange: string;
  urgent: string;
  urgentHint: string;
  asap: string;
  asapSummary: string;
  urgentClosed: string;
  address: string;
  addressPlaceholder: string;
  description: string;
  descriptionPlaceholder: string;
  next: string;
  summaryTitle: string;
  provider: string;
  when: string;
  problem: string;
  edit: string;
  confirm: string;
  sent: string;
  failures: Record<SubmitFailure, string>;
  close: string;
  notClientTitle: string;
  notClientMessage: string;
  errors: {
    service: string;
    invalid: string;
    slotTaken: string;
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
    time: 'À quelle heure ?',
    pickDay: 'Choisissez d’abord un jour.',
    taken: 'déjà pris',
    invalidSlot: 'Créneaux de 07:00 à 20:00, toutes les 30 minutes',
    outOfRange: 'Réservez entre aujourd’hui et dans 28 jours',
    urgent: 'C’est urgent',
    urgentHint: 'Le prestataire est prévenu tout de suite, sans choisir de créneau.',
    asap: 'Dès que possible, aujourd’hui avant 20:00',
    asapSummary: 'Dès que possible (urgent)',
    urgentClosed: 'Les demandes urgentes sont possibles de 07:00 à 20:00',
    address: 'Adresse',
    addressPlaceholder: 'Rue, numéro, ville',
    description: 'Décrivez le problème',
    descriptionPlaceholder: 'Ex. : fuite au chauffe-eau, la vanne est fermée.',
    next: 'Continuer',
    summaryTitle: 'Vérifiez votre demande',
    provider: 'Artisan',
    when: 'Date et heure',
    problem: 'Problème',
    edit: 'Modifier',
    confirm: 'Confirmer',
    sent: 'Demande envoyée',
    failures: {
      fields: 'Vérifiez les champs en rouge',
      slotTaken: 'Ce créneau est déjà pris',
      unavailable: 'Cet artisan ne prend plus de réservations',
      network: 'Impossible de joindre le serveur. Vérifiez votre connexion.',
      generic: 'Envoi impossible. Réessayez.',
    },
    close: 'Fermer',
    notClientTitle: 'Réservation réservée aux clients',
    notClientMessage: 'Connectez-vous avec un compte client pour réserver.',
    errors: {
      service: 'Ce service n’est plus proposé',
      invalid: 'Vérifiez ce champ',
      slotTaken: 'Ce créneau est déjà pris, choisissez-en un autre',
      day: 'Choisissez une date',
      time: 'Choisissez une heure',
      past: 'Choisissez une heure au moins 2 h à l’avance',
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
    time: 'في أي ساعة؟',
    pickDay: 'اختر يومًا أولاً.',
    taken: 'محجوز',
    invalidSlot: 'المواعيد من 07:00 إلى 20:00 كل 30 دقيقة',
    outOfRange: 'احجز من اليوم إلى 28 يومًا',
    urgent: 'الأمر مستعجل',
    urgentHint: 'يُبلَّغ الحرفي فورًا، دون اختيار موعد.',
    asap: 'في أقرب وقت، اليوم قبل 20:00',
    asapSummary: 'في أقرب وقت (مستعجل)',
    urgentClosed: 'الطلبات المستعجلة ممكنة من 07:00 إلى 20:00',
    address: 'العنوان',
    addressPlaceholder: 'النهج، الرقم، المدينة',
    description: 'صف المشكلة',
    descriptionPlaceholder: 'مثال: تسرب في سخان الماء، الصمام مغلق.',
    next: 'متابعة',
    summaryTitle: 'تحقق من طلبك',
    provider: 'الحرفي',
    when: 'التاريخ والساعة',
    problem: 'المشكلة',
    edit: 'تعديل',
    confirm: 'تأكيد',
    sent: 'تم إرسال الطلب',
    failures: {
      fields: 'تحقق من الحقول باللون الأحمر',
      slotTaken: 'هذا الموعد محجوز',
      unavailable: 'هذا الحرفي لم يعد يقبل الحجوزات',
      network: 'تعذر الاتصال بالخادم. تحقق من اتصالك.',
      generic: 'تعذر الإرسال. حاول مرة أخرى.',
    },
    close: 'إغلاق',
    notClientTitle: 'الحجز للحرفاء فقط',
    notClientMessage: 'سجّل الدخول بحساب حريف للحجز.',
    errors: {
      service: 'هذه الخدمة لم تعد متوفرة',
      invalid: 'تحقق من هذا الحقل',
      slotTaken: 'هذا الموعد محجوز، اختر موعدًا آخر',
      day: 'اختر تاريخًا',
      time: 'اختر ساعة',
      past: 'اختر وقتًا بعد ساعتين على الأقل',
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
    time: 'What time?',
    pickDay: 'Choose a day first.',
    taken: 'already booked',
    invalidSlot: 'Slots are from 07:00 to 20:00, every 30 minutes',
    outOfRange: 'Book from today to 28 days ahead',
    urgent: 'It’s urgent',
    urgentHint: 'The provider is told right away, with no time slot to choose.',
    asap: 'As soon as possible, today before 20:00',
    asapSummary: 'As soon as possible (urgent)',
    urgentClosed: 'Urgent requests are possible from 07:00 to 20:00',
    address: 'Address',
    addressPlaceholder: 'Street, number, town',
    description: 'Describe the problem',
    descriptionPlaceholder: 'E.g. the water heater leaks, the valve is closed.',
    next: 'Continue',
    summaryTitle: 'Check your request',
    provider: 'Provider',
    when: 'Date and time',
    problem: 'Problem',
    edit: 'Edit',
    confirm: 'Confirm',
    sent: 'Request sent',
    failures: {
      fields: 'Check the fields in red',
      slotTaken: 'That time is already taken',
      unavailable: 'This provider no longer takes bookings',
      network: 'The server could not be reached. Check your connection.',
      generic: 'The request could not be sent. Try again.',
    },
    close: 'Close',
    notClientTitle: 'Booking is for clients',
    notClientMessage: 'Log in with a client account to book.',
    errors: {
      service: 'This service is no longer offered',
      invalid: 'Check this field',
      slotTaken: 'That time is already taken, choose another',
      day: 'Choose a date',
      time: 'Choose a time',
      past: 'Choose a time at least 2 hours ahead',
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
  server?: ServerFieldError,
): string | undefined {
  // The app's own rules first, then what the server refused. Except a slot that was just taken: it
  // is no longer chosen, and "choose a time" would not say why.
  if (server === 'slotTaken') return strings.errors.slotTaken;
  if (!error) {
    if (!server) return undefined;
    if (server === 'invalidSlot') return strings.invalidSlot;
    return server === 'outOfRange' ? strings.outOfRange : strings.errors.invalid;
  }
  if (field === 'day') return strings.errors.day;
  if (field === 'time') return error === 'past' ? strings.errors.past : strings.errors.time;
  return error === 'past' || error === 'closed' ? undefined : strings.errors[field][error];
}

const DATE_TAGS: Record<AppLocale, string> = { fr: 'fr-TN', ar: 'ar-TN', en: 'en-GB' };

const formatKey = (day: string, locale: AppLocale, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(DATE_TAGS[locale], { ...options, timeZone: 'UTC' }).format(dayDate(day));

// "ven. 4 déc." in the language of the app.
export function formatDay(day: string, locale: AppLocale): string {
  return formatKey(day, locale, { weekday: 'short', day: 'numeric', month: 'short' });
}

// What a screen reader says for a day of the calendar: "jeudi 24 décembre".
export function spokenDay(day: string, locale: AppLocale): string {
  return formatKey(day, locale, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function weekdayName(day: string, locale: AppLocale): string {
  return formatKey(day, locale, { weekday: 'short' });
}

export function monthName(day: string, locale: AppLocale): string {
  return formatKey(day, locale, { month: 'long', year: 'numeric' });
}

// "09:30", 24 hours in every language.
export function formatTime({ hours, minutes }: Time): string {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
