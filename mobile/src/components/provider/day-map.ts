import { GREATER_TUNIS_REGION, type MapRegion } from '@/components/search/map';
import { hourText } from '@/lib/agenda';
import { getAppLocale, type AppLocale } from '@/lib/locale';
import { tunisDate } from '@/lib/schedule';

import type { Agenda, BookingStatus } from './agenda';
import { isValidCoordinates, type Coordinates } from './location';

// "Ma journée" (R24): today's jobs of the logged-in provider, on a map and in a numbered list. Without
// React, so it is tested in __tests__/day-map.test.ts. The data is the month agenda of the provider
// (GET /api/provider/agenda): the server only sends the bookings of the caller.

// The jobs of the day: the bookings the provider accepted and the ones in progress. A pending request
// is not a job yet, and a finished, declined or cancelled one is not on the road any more.
export const DAY_MAP_STATUSES: readonly BookingStatus[] = ['ACCEPTED', 'IN_PROGRESS'];

export type DayJob = Readonly<{
  id: string;
  // 1, 2, 3... in the order of the day: the number on the pin and in the list.
  number: number;
  scheduledAt: string;
  // "09:30", in Tunis, always with Latin digits.
  time: string;
  status: BookingStatus;
  clientName: string;
  address: string | null;
  // Null when the booking has no position (made before positions existed): it stays in the list.
  position: Coordinates | null;
}>;

// Today's jobs, in time order. "Today" is the day in Tunis, whatever the zone of the phone: from midnight
// to midnight in Tunis. The day of each booking is read again from its time, so a wrong day in the
// answer can not put tomorrow's job on today's map.
export function todayJobs(agenda: Agenda | null, now: Date): DayJob[] {
  if (agenda === null) return [];
  const today = tunisDate(now);
  const bookings = agenda.days
    .filter((day) => day.date === today)
    .flatMap((day) => day.bookings)
    .filter(
      (booking) =>
        DAY_MAP_STATUSES.includes(booking.status) &&
        tunisDate(new Date(booking.scheduledAt)) === today,
    )
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime() ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  return bookings.map((booking, index) => {
    const position = { latitude: booking.latitude, longitude: booking.longitude };
    const address = booking.address?.trim();
    return {
      id: booking.id,
      number: index + 1,
      scheduledAt: booking.scheduledAt,
      time: hourText(booking.scheduledAt),
      status: booking.status,
      clientName: booking.clientName,
      address: address ? address : null,
      position: isValidCoordinates(position) ? position : null,
    };
  });
}

export function jobsWithPosition(jobs: readonly DayJob[]): (DayJob & { position: Coordinates })[] {
  return jobs.filter((job): job is DayJob & { position: Coordinates } => job.position !== null);
}

// The region that shows every pin (and the provider when his position is known), with a margin. Without
// any point, Greater Tunis.
export function regionForJobs(jobs: readonly DayJob[], own: Coordinates | null = null): MapRegion {
  const points = jobsWithPosition(jobs).map((job) => job.position);
  if (own !== null) points.push(own);
  if (points.length === 0) return GREATER_TUNIS_REGION;
  const lats = points.map((point) => point.latitude);
  const lngs = points.map((point) => point.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const delta = Math.max(0.02, Math.max(maxLat - minLat, maxLng - minLng) * 1.5);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: delta,
    longitudeDelta: delta,
  };
}

// "Itinéraire": the system link that opens the maps app of the phone with the way to the job (Apple
// Plans on iOS, the default maps app on Android). By position when there is one, else by address; null
// when there is neither.
export function directionsUrl(
  job: Pick<DayJob, 'position' | 'address'>,
  os: string,
): string | null {
  if (job.position !== null) {
    const place = `${job.position.latitude},${job.position.longitude}`;
    return os === 'ios' ? `maps://?daddr=${place}` : `geo:${place}?q=${place}`;
  }
  if (job.address !== null) {
    const query = encodeURIComponent(job.address);
    return os === 'ios' ? `maps://?daddr=${query}` : `geo:0,0?q=${query}`;
  }
  return null;
}

// "2027-01-02" -> "02/01/2027" (the way dates are written in Tunisia, Latin digits in every language).
export function dayText(now: Date): string {
  const [year, month, day] = tunisDate(now).split('-');
  return `${day}/${month}/${year}`;
}

// ---------- texts ----------
// French, Arabic and English. They follow the language of the app (lib/locale.ts). The Arabic texts
// should be read by a native speaker before release.

export type DayMapTexts = Readonly<{
  title: string;
  open: string;
  openHint: string;
  back: string;
  today: (date: string) => string;
  count: (n: number) => string;
  mapLabel: string;
  listTitle: string;
  directions: string;
  directionsLabel: (job: DayJob) => string;
  noPosition: string;
  noAddress: string;
  emptyTitle: string;
  emptyMessage: string;
  loading: string;
  errorTitle: string;
  retry: string;
  refreshFailed: string;
  myPosition: string;
  locating: string;
  positionDenied: string;
  positionBlocked: string;
  positionFailed: string;
  openFailed: string;
  status: Readonly<Record<'ACCEPTED' | 'IN_PROGRESS', string>>;
  pinLabel: (job: DayJob) => string;
  rowLabel: (job: DayJob) => string;
}>;

function statusOf(texts: Pick<DayMapTexts, 'status'>, status: BookingStatus): string {
  return status === 'IN_PROGRESS' ? texts.status.IN_PROGRESS : texts.status.ACCEPTED;
}

const fr: DayMapTexts = {
  title: 'Ma journée',
  open: 'Voir ma journée sur la carte',
  openHint: 'Ouvre la carte des interventions du jour',
  back: 'Retour',
  today: (date) => `Aujourd’hui, ${date}`,
  count: (n) => (n <= 1 ? `${n} intervention` : `${n} interventions`),
  mapLabel: 'Carte des interventions du jour',
  listTitle: 'Interventions du jour',
  directions: 'Itinéraire',
  directionsLabel: (job) => `Itinéraire vers l’intervention ${job.number}, ${job.clientName}`,
  noPosition: 'Pas de position sur la carte',
  noAddress: 'Adresse non disponible',
  emptyTitle: 'Aucune intervention aujourd’hui',
  emptyMessage: 'Les réservations acceptées pour aujourd’hui apparaîtront ici.',
  loading: 'Chargement de ma journée',
  errorTitle: 'Ma journée n’a pas pu être chargée',
  retry: 'Réessayer',
  refreshFailed: 'Ma journée n’a pas pu être actualisée.',
  myPosition: 'Ma position',
  locating: 'Recherche de ma position',
  positionDenied: 'Position refusée : la carte fonctionne sans elle.',
  positionBlocked:
    'La position est bloquée dans les réglages du téléphone : la carte fonctionne sans elle.',
  positionFailed: 'Votre position n’a pas pu être lue.',
  openFailed: 'L’application de cartes n’a pas pu s’ouvrir.',
  status: { ACCEPTED: 'Acceptée', IN_PROGRESS: 'En cours' },
  pinLabel: (job) => `${job.number}. ${job.time}, ${job.clientName}`,
  rowLabel: (job) =>
    [
      `Intervention ${job.number} à ${job.time}`,
      job.clientName,
      statusOf(fr, job.status),
      job.address ?? fr.noAddress,
      ...(job.position === null ? [fr.noPosition] : []),
    ].join(', '),
};

const en: DayMapTexts = {
  title: 'My day',
  open: 'See my day on the map',
  openHint: 'Opens the map of today’s jobs',
  back: 'Back',
  today: (date) => `Today, ${date}`,
  count: (n) => (n === 1 ? '1 job' : `${n} jobs`),
  mapLabel: 'Map of today’s jobs',
  listTitle: 'Today’s jobs',
  directions: 'Directions',
  directionsLabel: (job) => `Directions to job ${job.number}, ${job.clientName}`,
  noPosition: 'No position on the map',
  noAddress: 'Address not available',
  emptyTitle: 'No job today',
  emptyMessage: 'Bookings you accepted for today will show here.',
  loading: 'Loading my day',
  errorTitle: 'My day could not be loaded',
  retry: 'Try again',
  refreshFailed: 'My day could not be refreshed.',
  myPosition: 'My position',
  locating: 'Finding my position',
  positionDenied: 'Location refused: the map works without it.',
  positionBlocked: 'Location is blocked in the phone settings: the map works without it.',
  positionFailed: 'Your position could not be read.',
  openFailed: 'The maps app could not be opened.',
  status: { ACCEPTED: 'Accepted', IN_PROGRESS: 'In progress' },
  pinLabel: (job) => `${job.number}. ${job.time}, ${job.clientName}`,
  rowLabel: (job) =>
    [
      `Job ${job.number} at ${job.time}`,
      job.clientName,
      statusOf(en, job.status),
      job.address ?? en.noAddress,
      ...(job.position === null ? [en.noPosition] : []),
    ].join(', '),
};

const ar: DayMapTexts = {
  title: 'يومي',
  open: 'عرض يومي على الخريطة',
  openHint: 'يفتح خريطة أشغال اليوم',
  back: 'رجوع',
  today: (date) => `اليوم، ${date}`,
  count: (n) => `عدد الأشغال: ${n}`,
  mapLabel: 'خريطة أشغال اليوم',
  listTitle: 'أشغال اليوم',
  directions: 'الطريق',
  directionsLabel: (job) => `الطريق إلى الشغل ${job.number}، ${job.clientName}`,
  noPosition: 'لا يوجد موقع على الخريطة',
  noAddress: 'العنوان غير متوفر',
  emptyTitle: 'لا توجد أشغال اليوم',
  emptyMessage: 'الحجوزات التي قبلتها لليوم ستظهر هنا.',
  loading: 'جارٍ تحميل يومي',
  errorTitle: 'تعذّر تحميل يومي',
  retry: 'إعادة المحاولة',
  refreshFailed: 'تعذّر تحديث يومي.',
  myPosition: 'موقعي',
  locating: 'جارٍ البحث عن موقعي',
  positionDenied: 'تم رفض الموقع: الخريطة تعمل بدونه.',
  positionBlocked: 'الموقع محظور في إعدادات الهاتف: الخريطة تعمل بدونه.',
  positionFailed: 'تعذّرت قراءة موقعك.',
  openFailed: 'تعذّر فتح تطبيق الخرائط.',
  status: { ACCEPTED: 'مقبول', IN_PROGRESS: 'جارٍ' },
  pinLabel: (job) => `${job.number}. ${job.time}، ${job.clientName}`,
  rowLabel: (job) =>
    [
      `الشغل ${job.number} على الساعة ${job.time}`,
      job.clientName,
      statusOf(ar, job.status),
      job.address ?? ar.noAddress,
      ...(job.position === null ? [ar.noPosition] : []),
    ].join('، '),
};

const TEXTS: Readonly<Record<AppLocale, DayMapTexts>> = { fr, en, ar };

export function dayMapTexts(locale: AppLocale = getAppLocale()): DayMapTexts {
  return TEXTS[locale];
}

// The message under the map when the position of the provider is not there. The screen keeps working.
export function positionMessage(
  status: 'idle' | 'loading' | 'ready' | 'denied' | 'blocked' | 'failed',
  texts: DayMapTexts,
): string | null {
  if (status === 'denied') return texts.positionDenied;
  if (status === 'blocked') return texts.positionBlocked;
  if (status === 'failed') return texts.positionFailed;
  return null;
}
