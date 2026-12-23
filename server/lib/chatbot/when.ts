import { dominantScript } from './reply-script';
import type { ChatLanguage } from './types';

// "Waktech ?" (When?): the question the chatbot asks after it shows providers, and the four answers
// the client can tap. The texts are fixed (no model), in the language and the letters of the client.
// The derja texts are not validated by a native speaker yet.

export const WHEN_VALUES = ['now', 'today', 'tomorrow', 'flexible'] as const;
export type When = (typeof WHEN_VALUES)[number];

export type WhenVariant = 'fr' | 'en' | 'ar' | 'derjaLatin' | 'derjaArabic';

// The same rule as the "no provider" reply: Arabic letters get the Arabic text, anything else the Latin one.
export function whenVariant(language: ChatLanguage, reply: string): WhenVariant {
  if (language === 'fr') return 'fr';
  if (language === 'en') return 'en';
  if (language === 'ar') return 'ar';
  return dominantScript(reply) === 'arabic' ? 'derjaArabic' : 'derjaLatin';
}

const LABELS: Record<WhenVariant, Record<When, string>> = {
  fr: { now: 'Maintenant', today: "Aujourd'hui", tomorrow: 'Demain', flexible: 'Un autre jour' },
  en: { now: 'Now', today: 'Today', tomorrow: 'Tomorrow', flexible: 'Another day' },
  ar: { now: 'الآن', today: 'اليوم', tomorrow: 'غدًا', flexible: 'يوم آخر' },
  derjaLatin: { now: 'Tawa', today: 'Lyoum', tomorrow: 'Ghodwa', flexible: 'Nkhayar nhar' },
  derjaArabic: { now: 'توا', today: 'اليوم', tomorrow: 'غدوة', flexible: 'نختار نهار' },
};

const QUESTION: Record<WhenVariant, string> = {
  fr: 'Pour quand ?',
  en: 'When do you need it?',
  ar: 'متى تحتاج الخدمة؟',
  derjaLatin: 'Waktech ?',
  derjaArabic: 'وقتاش ؟',
};

export type WhenChip = { id: When; label: string };
export type WhenChips = { question: string; options: WhenChip[] };

export function whenChips(variant: WhenVariant): WhenChips {
  return {
    question: QUESTION[variant],
    options: WHEN_VALUES.map((id) => ({ id, label: LABELS[variant][id] })),
  };
}

export function whenLabel(variant: WhenVariant, when: When): string {
  return LABELS[variant][when];
}

// The nearest free time, written for the client: "demain 10:30" is not possible without a calendar
// in every language, so the date and the time are written with Intl, in Tunisia time.
const LOCALES: Record<WhenVariant, string> = {
  fr: 'fr-FR',
  en: 'en-GB',
  ar: 'ar-TN-u-nu-latn',
  derjaLatin: 'fr-FR',
  derjaArabic: 'ar-TN-u-nu-latn',
};

export function formatFreeTime(start: Date, variant: WhenVariant): string {
  return new Intl.DateTimeFormat(LOCALES[variant], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Africa/Tunis',
  }).format(start);
}

export function foundReply(variant: WhenVariant, when: When): string {
  const label = LABELS[variant][when];
  switch (variant) {
    case 'fr':
      return when === 'flexible'
        ? 'Voici les meilleurs prestataires. Vous choisirez le jour sur leur page.'
        : `Voici les prestataires libres (${label.toLowerCase()}).`;
    case 'en':
      return when === 'flexible'
        ? 'Here are the best providers. You will pick the day on their page.'
        : `Here are the providers who are free (${label.toLowerCase()}).`;
    case 'ar':
      return when === 'flexible'
        ? 'هؤلاء أفضل مقدمي الخدمة. ستختار اليوم من صفحتهم.'
        : `هؤلاء مقدمو الخدمة المتاحون (${label}).`;
    case 'derjaArabic':
      return when === 'flexible'
        ? 'هاو أحسن الناس. تختار النهار في الصفحة متاعهم.'
        : `هاو اللي فاضيين (${label}).`;
    case 'derjaLatin':
      return when === 'flexible'
        ? 'Hawka a7sen el nes. Takhtar en-nhar fel page mteehom.'
        : `Hawka elli fadhyin (${label}).`;
  }
}

export function noneFreeReply(variant: WhenVariant, when: When, nextFree: Date | null): string {
  const label = LABELS[variant][when];
  const next = nextFree ? formatFreeTime(nextFree, variant) : null;
  switch (variant) {
    case 'fr':
      return next
        ? `Personne n'est libre (${label.toLowerCase()}). Le plus proche : ${next}.`
        : `Personne n'est libre (${label.toLowerCase()}) et rien cette semaine.`;
    case 'en':
      return next
        ? `Nobody is free (${label.toLowerCase()}). The closest time: ${next}.`
        : `Nobody is free (${label.toLowerCase()}) and nothing this week.`;
    case 'ar':
      return next
        ? `لا أحد متاح (${label}). أقرب وقت: ${next}.`
        : `لا أحد متاح (${label}) ولا شيء هذا الأسبوع.`;
    case 'derjaArabic':
      return next
        ? `ما فما حتى واحد فاضي (${label}). أقرب وقت: ${next}.`
        : `ما فما حتى واحد فاضي (${label}) وما فما شي الجمعة هاذي.`;
    case 'derjaLatin':
      return next
        ? `Ma famma hatta we7ed fadhi (${label}). A9rab wa9t: ${next}.`
        : `Ma famma hatta we7ed fadhi (${label}) w ma famma chay el jem3a hedhi.`;
  }
}
