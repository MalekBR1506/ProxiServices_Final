import {
  agendaKeys,
  agendaStrings,
  statusKeys,
  statusLabels,
  weekdayLetters,
} from '@/components/provider/agenda';
import { calendarKeys, calendarStrings } from '@/components/provider/calendar';
import i18n from '@/i18n';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import { textsWith } from '@/i18n/live';
import { hourText, monthLabel } from '@/lib/agenda';
import { dayLabel, dayName, describeTimeOff, monthShort } from '@/lib/schedule';

// The Calendrier tab of a provider (hours, days off, agenda) in French, Arabic and English: every key
// exists in the three dictionaries, the day and month names follow the language, and the numbers and
// hours keep Latin digits.

const DICTIONARIES = { fr, ar, en } as const;
type Language = keyof typeof DICTIONARIES;

function textOf(dictionary: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[part]
          : undefined,
      dictionary,
    );
}

const keyOf = (entry: string | readonly [string, unknown]) =>
  typeof entry === 'string' ? entry : entry[0];

const USED_KEYS = [
  ...Object.values(calendarKeys).map(keyOf),
  'provider.calendar.startSheet',
  'provider.calendar.endSheet',
  'provider.calendar.offConfirmMessage',
  ...Object.values(agendaKeys),
  ...Object.values(statusKeys),
  'provider.agenda.bookingsOf',
  'provider.agenda.cellNone',
  'provider.agenda.cell',
  'provider.agenda.cellTimeOff',
  'provider.agenda.bookingCount_other',
  ...[0, 1, 2, 3, 4, 5, 6].flatMap((day) => [
    `provider.dates.weekdays.${day}`,
    `provider.dates.weekdaysShort.${day}`,
    `provider.dates.weekdayLetters.${day}`,
  ]),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].flatMap((month) => [
    `provider.dates.months.${month}`,
    `provider.dates.monthsShort.${month}`,
  ]),
  'provider.dates.range',
];

const TUNISIAN_MONTHS = [
  'جانفي',
  'فيفري',
  'مارس',
  'أفريل',
  'ماي',
  'جوان',
  'جويلية',
  'أوت',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const ARABIC_LETTER = /[؀-ۿ]/;

async function inLanguage(language: Language) {
  await i18n.changeLanguage(language);
}

afterEach(async () => {
  await i18n.changeLanguage('fr');
});

describe('the keys of the Calendrier tab', () => {
  it('exist, not empty, in French, Arabic and English', () => {
    for (const language of Object.keys(DICTIONARIES) as Language[]) {
      const missing = USED_KEYS.filter((key) => {
        const text = textOf(DICTIONARIES[language], key);
        return typeof text !== 'string' || text.trim() === '';
      });
      expect({ language, missing }).toEqual({ language, missing: [] });
    }
  });

  it('are Arabic in ar.json', () => {
    for (const key of USED_KEYS) expect(textOf(ar, key)).toMatch(ARABIC_LETTER);
  });
});

describe('the French texts do not change', () => {
  it('keeps the titles, the statuses and the labels of a day', () => {
    expect(calendarStrings.title).toBe('Calendrier');
    expect(calendarStrings.offReasonTooLong).toBe('Le motif ne peut pas dépasser 200 caractères.');
    expect(calendarStrings.startSheet('Lundi')).toBe('Lundi : heure de début');
    expect(calendarStrings.offConfirmMessage('lun. 21 déc. 2026')).toBe(
      'Le congé « lun. 21 déc. 2026 » sera supprimé.',
    );
    expect(agendaStrings.bookingsOf('lun. 21 déc. 2026')).toBe('Réservations du lun. 21 déc. 2026');
    expect(statusLabels.IN_PROGRESS).toBe('En cours');
    expect(weekdayLetters()).toEqual(['L', 'M', 'M', 'J', 'V', 'S', 'D']);
  });

  it('keeps the screen reader label of a day', () => {
    expect(agendaStrings.cellLabel('lun. 21 déc. 2026', 0, false)).toBe(
      'lun. 21 déc. 2026 : aucune réservation',
    );
    expect(agendaStrings.cellLabel('lun. 21 déc. 2026', 1, false)).toBe(
      'lun. 21 déc. 2026 : 1 réservation',
    );
    expect(agendaStrings.cellLabel('lun. 21 déc. 2026', 3, true)).toBe(
      'lun. 21 déc. 2026 : 3 réservations, jour de congé',
    );
  });
});

describe('the days and the months', () => {
  it('in French', () => {
    expect(dayName(1)).toBe('Lundi');
    expect(dayName(0)).toBe('Dimanche');
    expect(monthLabel('2026-02')).toBe('Février 2026');
    expect(dayLabel('2026-12-21')).toBe('lun. 21 déc. 2026');
  });

  it('in English', async () => {
    await inLanguage('en');
    expect(dayName(1)).toBe('Monday');
    expect(dayName(0)).toBe('Sunday');
    expect(monthLabel('2026-02')).toBe('February 2026');
    expect(dayLabel('2026-12-21')).toBe('Mon 21 Dec 2026');
    expect(weekdayLetters()).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
  });

  it('in Arabic, with the month names used in Tunisia', async () => {
    await inLanguage('ar');
    expect(dayName(1)).toBe('الإثنين');
    expect(dayName(5)).toBe('الجمعة');
    expect(
      Array.from({ length: 12 }, (_, index) =>
        monthLabel(`2026-${String(index + 1).padStart(2, '0')}`),
      ),
    ).toEqual(TUNISIAN_MONTHS.map((name) => `${name} 2026`));
    expect(Array.from({ length: 12 }, (_, index) => monthShort(index + 1))).toEqual(
      TUNISIAN_MONTHS,
    );
    expect(dayLabel('2026-12-21')).toBe('الإثنين 21 ديسمبر 2026');
    expect(weekdayLetters()).toHaveLength(7);
  });

  it('keep Latin digits for the days, the years and the hours in every language', async () => {
    for (const language of ['fr', 'ar', 'en'] as const) {
      await inLanguage(language);
      expect(dayLabel('2026-12-21')).toMatch(/ 21 .* 2026$/);
      expect(monthLabel('2026-12')).toMatch(/ 2026$/);
      expect(hourText('2026-12-21T08:00:00.000Z')).toBe('09:00');
      expect(dayLabel('2026-12-21')).not.toMatch(/[٠-٩]/);
    }
  });

  it('give an empty name for a weekday or a month that does not exist', () => {
    expect(dayName(7)).toBe('');
    expect(monthLabel('2026-13')).toBe(' 2026');
  });
});

describe('a period of days off', () => {
  const from = '2026-12-20T23:00:00.000Z';
  const to = '2026-12-23T23:00:00.000Z';

  it('keeps the French arrow', () => {
    expect(describeTimeOff(from, to)).toBe('lun. 21 déc. 2026 → mer. 23 déc. 2026');
  });

  it('reads "from ... to ..." in Arabic, which a right-to-left line shows the right way', async () => {
    await inLanguage('ar');
    expect(describeTimeOff(from, to)).toBe('من الإثنين 21 ديسمبر 2026 إلى الأربعاء 23 ديسمبر 2026');
  });
});

describe('a language change', () => {
  it('changes the texts at once, without a new import', async () => {
    expect(calendarStrings.hoursTitle).toBe('Horaires de la semaine');
    await inLanguage('ar');
    expect(calendarStrings.hoursTitle).toBe('ساعات العمل في الأسبوع');
    expect(statusLabels.ACCEPTED).toBe('مقبول');
    await inLanguage('en');
    expect(calendarStrings.hoursTitle).toBe('Weekly hours');
  });

  it('changes what a component reads with its t', () => {
    expect(textsWith(i18n.getFixedT('ar'), calendarKeys).title).toBe('التقويم');
    expect(textsWith(i18n.getFixedT('en'), agendaKeys).previous).toBe('Previous month');
    expect(dayName(1, i18n.getFixedT('ar'))).toBe('الإثنين');
    expect(monthLabel('2026-06', i18n.getFixedT('ar'))).toBe('جوان 2026');
  });

  it('counts the bookings of a day with the Arabic plural', async () => {
    await inLanguage('ar');
    expect(agendaStrings.cellLabel('الإثنين 21 ديسمبر 2026', 1, false)).toBe(
      'يوم الإثنين 21 ديسمبر 2026: حجز واحد',
    );
    expect(agendaStrings.cellLabel('الإثنين 21 ديسمبر 2026', 3, true)).toBe(
      'يوم الإثنين 21 ديسمبر 2026: 3 حجوزات، يوم عطلة',
    );
    expect(agendaStrings.cellLabel('الإثنين 21 ديسمبر 2026', 0, false)).toBe(
      'يوم الإثنين 21 ديسمبر 2026: لا توجد حجوزات',
    );
  });
});
