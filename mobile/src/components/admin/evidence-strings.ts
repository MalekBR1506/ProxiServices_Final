import { getAppLocale, type AppLocale } from '@/lib/locale';

// Texts of the evidence screen of a report (task R33) in the three languages of the app. {n}, {total},
// {recent}, {noShow}, {average} are replaced. Kept here, not in the shared i18n files, so the panel can
// be merged without touching them. The Arabic texts should be read by a native speaker.

export type EvidenceTexts = {
  title: string;
  back: string;
  loading: string;
  error: string;
  notFound: string;
  forbidden: string;
  notAvailable: string;
  // A field of a pull request not merged yet, once the server sends it.
  recorded: string;
  sections: {
    booking: string;
    timeline: string;
    messages: string;
    reports: string;
    history: string;
  };
  booking: {
    status: string;
    scheduledAt: string;
    createdAt: string;
    service: string;
    address: string;
    description: string;
    estimate: string;
    finalPrice: string;
    enRoute: string;
    arrived: string;
    photos: string;
  };
  sides: { CLIENT: string; PROVIDER: string; unknown: string };
  bookingStatus: Record<string, string>;
  reportStatus: Record<string, string>;
  reasons: Record<string, string>;
  noTimeline: string;
  noMessages: string;
  truncated: string;
  read: string;
  unread: string;
  noReports: string;
  filedBy: string;
  history: {
    reportsAgainst: string;
    cancelled: string;
    completed: string;
    warnings: string;
    warningsLine: string;
    rating: string;
    ratingValue: string;
    latest: string;
  };
};

const fr: EvidenceTexts = {
  title: 'Preuves de la réservation',
  back: 'Retour',
  loading: 'Chargement des preuves…',
  error: "Les preuves n'ont pas pu être chargées.",
  notFound: "Cette réservation n'existe plus.",
  forbidden: "Vous n'avez pas accès à ces preuves.",
  notAvailable: 'Non disponible',
  recorded: 'Enregistré',
  sections: {
    booking: 'Réservation',
    timeline: 'Chronologie',
    messages: 'Messages',
    reports: 'Signalements de cette réservation',
    history: 'Historique des deux personnes',
  },
  booking: {
    status: 'Statut',
    scheduledAt: 'Rendez-vous',
    createdAt: 'Demande envoyée le',
    service: 'Service',
    address: 'Adresse',
    description: 'Demande du client',
    estimate: 'Devis',
    finalPrice: 'Prix final',
    enRoute: 'Départ « En route »',
    arrived: 'Arrivée',
    photos: 'Photos avant / après',
  },
  sides: { CLIENT: 'Client', PROVIDER: 'Artisan', unknown: 'Non précisé' },
  bookingStatus: {
    PENDING: 'Envoyée',
    ACCEPTED: 'Acceptée',
    DECLINED: 'Refusée',
    IN_PROGRESS: 'Commencée',
    COMPLETED: 'Terminée',
    CANCELLED: 'Annulée',
  },
  reportStatus: { OPEN: 'Ouvert', IN_REVIEW: 'En cours', RESOLVED: 'Résolu', REJECTED: 'Rejeté' },
  reasons: {
    NO_SHOW: 'Absence',
    QUALITY: 'Qualité du travail',
    PRICE: 'Prix',
    BEHAVIOUR: 'Comportement',
    OTHER: 'Autre',
  },
  noTimeline: 'Aucune étape enregistrée.',
  noMessages: 'Aucun message dans cette réservation.',
  truncated: 'Seuls les 500 premiers messages sont affichés.',
  read: 'Lu',
  unread: 'Non lu',
  noReports: 'Aucun signalement.',
  filedBy: 'Par',
  history: {
    reportsAgainst: 'Signalements contre cette personne',
    cancelled: 'Réservations annulées',
    completed: 'Réservations terminées',
    warnings: 'Avertissements',
    warningsLine: '{total} au total, {recent} ces 3 derniers mois, {noShow} pour absence',
    rating: 'Note',
    ratingValue: '{average} sur 5 ({n} avis)',
    latest: 'Derniers avertissements',
  },
};

const en: EvidenceTexts = {
  title: 'Booking evidence',
  back: 'Back',
  loading: 'Loading the evidence…',
  error: 'The evidence could not be loaded.',
  notFound: 'This booking no longer exists.',
  forbidden: 'You do not have access to this evidence.',
  notAvailable: 'Not available',
  recorded: 'Recorded',
  sections: {
    booking: 'Booking',
    timeline: 'Timeline',
    messages: 'Messages',
    reports: 'Reports on this booking',
    history: 'History of both people',
  },
  booking: {
    status: 'Status',
    scheduledAt: 'Appointment',
    createdAt: 'Request sent on',
    service: 'Service',
    address: 'Address',
    description: "Client's request",
    estimate: 'Estimate',
    finalPrice: 'Final price',
    enRoute: '"On my way" time',
    arrived: 'Arrival',
    photos: 'Before / after photos',
  },
  sides: { CLIENT: 'Client', PROVIDER: 'Provider', unknown: 'Not stated' },
  bookingStatus: {
    PENDING: 'Sent',
    ACCEPTED: 'Accepted',
    DECLINED: 'Declined',
    IN_PROGRESS: 'Started',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
  },
  reportStatus: {
    OPEN: 'Open',
    IN_REVIEW: 'In review',
    RESOLVED: 'Resolved',
    REJECTED: 'Rejected',
  },
  reasons: {
    NO_SHOW: 'No-show',
    QUALITY: 'Quality of the work',
    PRICE: 'Price',
    BEHAVIOUR: 'Behaviour',
    OTHER: 'Other',
  },
  noTimeline: 'No step recorded.',
  noMessages: 'No message in this booking.',
  truncated: 'Only the first 500 messages are shown.',
  read: 'Read',
  unread: 'Unread',
  noReports: 'No report.',
  filedBy: 'By',
  history: {
    reportsAgainst: 'Reports against this person',
    cancelled: 'Cancelled bookings',
    completed: 'Completed bookings',
    warnings: 'Warnings',
    warningsLine: '{total} in all, {recent} in the last 3 months, {noShow} for no-show',
    rating: 'Rating',
    ratingValue: '{average} out of 5 ({n} reviews)',
    latest: 'Latest warnings',
  },
};

const ar: EvidenceTexts = {
  title: 'أدلة الحجز',
  back: 'رجوع',
  loading: 'جارٍ تحميل الأدلة…',
  error: 'تعذّر تحميل الأدلة.',
  notFound: 'هذا الحجز لم يعد موجودًا.',
  forbidden: 'لا يمكنك الاطلاع على هذه الأدلة.',
  notAvailable: 'غير متوفر',
  recorded: 'مسجّل',
  sections: {
    booking: 'الحجز',
    timeline: 'التسلسل الزمني',
    messages: 'الرسائل',
    reports: 'بلاغات هذا الحجز',
    history: 'سجل الطرفين',
  },
  booking: {
    status: 'الحالة',
    scheduledAt: 'الموعد',
    createdAt: 'تاريخ إرسال الطلب',
    service: 'الخدمة',
    address: 'العنوان',
    description: 'طلب الحريف',
    estimate: 'التقدير',
    finalPrice: 'السعر النهائي',
    enRoute: 'وقت «في الطريق»',
    arrived: 'الوصول',
    photos: 'صور قبل / بعد',
  },
  sides: { CLIENT: 'الحريف', PROVIDER: 'الحرفي', unknown: 'غير محدد' },
  bookingStatus: {
    PENDING: 'مُرسل',
    ACCEPTED: 'مقبول',
    DECLINED: 'مرفوض',
    IN_PROGRESS: 'بدأ',
    COMPLETED: 'منتهٍ',
    CANCELLED: 'ملغى',
  },
  reportStatus: { OPEN: 'مفتوح', IN_REVIEW: 'قيد المعالجة', RESOLVED: 'محلول', REJECTED: 'مرفوض' },
  reasons: {
    NO_SHOW: 'عدم الحضور',
    QUALITY: 'جودة العمل',
    PRICE: 'السعر',
    BEHAVIOUR: 'السلوك',
    OTHER: 'أخرى',
  },
  noTimeline: 'لا توجد مراحل مسجلة.',
  noMessages: 'لا توجد رسائل في هذا الحجز.',
  truncated: 'تُعرض أول 500 رسالة فقط.',
  read: 'مقروءة',
  unread: 'غير مقروءة',
  noReports: 'لا توجد بلاغات.',
  filedBy: 'من طرف',
  history: {
    reportsAgainst: 'البلاغات ضد هذا الشخص',
    cancelled: 'الحجوزات الملغاة',
    completed: 'الحجوزات المنتهية',
    warnings: 'الإنذارات',
    warningsLine: '{total} في المجموع، {recent} في الأشهر الثلاثة الأخيرة، {noShow} لعدم الحضور',
    rating: 'التقييم',
    ratingValue: '{average} من 5 ({n} تقييمات)',
    latest: 'آخر الإنذارات',
  },
};

export const evidenceStrings: Record<AppLocale, EvidenceTexts> = { fr, ar, en };

export function evidenceTexts(locale: AppLocale = getAppLocale()): EvidenceTexts {
  return evidenceStrings[locale];
}
