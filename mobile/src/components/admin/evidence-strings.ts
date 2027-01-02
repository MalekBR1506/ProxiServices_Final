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
  decision: {
    title: string;
    closed: string;
    otherSideTitle: string;
    otherSide: string;
    otherSideUnknown: string;
    warningTitle: string;
    warningWho: string;
    warningReason: string;
    severity: string;
    severityNormal: string;
    severitySerious: string;
    warningNote: string;
    giveWarning: string;
    warningGiven: string;
    noUser: string;
    effectsRecent: string;
    effectsSuspendedUntil: string;
    effectsSuspendedForever: string;
    effectsPenaltyUntil: string;
    effectsConfirm: string;
    noteLabel: string;
    notePlaceholder: string;
    noteRequired: string;
    resolve: string;
    reject: string;
    closedToast: string;
    errors: {
      network: string;
      notInReport: string;
      notFound: string;
      transition: string;
      validation: string;
      other: string;
    };
  };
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
  decision: {
    title: 'Décision',
    closed: 'Ce signalement est clos : la décision a déjà été prise.',
    otherSideTitle: "Version de l'autre partie",
    otherSide:
      "Demandez sa version à {side} ({name}) par téléphone ou par message, puis notez sa réponse dans la décision. L'application n'a pas encore de bouton pour la lui demander.",
    otherSideUnknown:
      "La personne qui a fait le signalement n'est pas connue : demandez leur version aux deux parties par téléphone ou par message.",
    warningTitle: 'Avertissement (facultatif)',
    warningWho: 'Personne avertie',
    warningReason: 'Motif',
    severity: 'Gravité',
    severityNormal: 'Normale',
    severitySerious: 'Grave',
    warningNote: "Note de l'avertissement (facultative)",
    giveWarning: "Donner l'avertissement",
    warningGiven: 'Avertissement enregistré.',
    noUser: "Cette personne n'est pas connue : aucun avertissement possible.",
    effectsRecent: 'Avertissements ces 3 derniers mois : {n}',
    effectsSuspendedUntil: "Compte suspendu jusqu'au {date}",
    effectsSuspendedForever: "Compte suspendu jusqu'à décision d'un administrateur",
    effectsPenaltyUntil: "Classement pénalisé jusqu'au {date}",
    effectsConfirm: 'Doit maintenant confirmer chaque réservation',
    noteLabel: 'Décision (obligatoire)',
    notePlaceholder: "Par exemple : l'artisan n'a pas prévenu, avertissement donné",
    noteRequired: 'Écrivez la décision avant de clore le signalement.',
    resolve: 'Clore : signalement fondé',
    reject: 'Clore : signalement rejeté',
    closedToast: 'Signalement clos',
    errors: {
      network: 'Impossible de joindre le serveur. Vérifiez la connexion.',
      notInReport: 'Cette personne ne fait pas partie de la réservation de ce signalement.',
      notFound: "Ce signalement ou cette personne n'existe plus.",
      transition: 'Ce signalement a déjà été traité par un autre administrateur.',
      validation: 'Un champ est trop long ou manquant.',
      other: "L'action n'a pas pu être faite. Réessayez.",
    },
  },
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
  decision: {
    title: 'Decision',
    closed: 'This report is closed: the decision was already made.',
    otherSideTitle: "The other side's version",
    otherSide:
      'Ask {side} ({name}) for their version by phone or by message, then write their answer in the decision. The app has no button to ask them yet.',
    otherSideUnknown:
      'Who filed the report is not known: ask both sides for their version by phone or by message.',
    warningTitle: 'Warning (optional)',
    warningWho: 'Person warned',
    warningReason: 'Reason',
    severity: 'Severity',
    severityNormal: 'Normal',
    severitySerious: 'Serious',
    warningNote: 'Note of the warning (optional)',
    giveWarning: 'Give the warning',
    warningGiven: 'Warning saved.',
    noUser: 'This person is not known: no warning is possible.',
    effectsRecent: 'Warnings in the last 3 months: {n}',
    effectsSuspendedUntil: 'Account suspended until {date}',
    effectsSuspendedForever: 'Account suspended until an admin decides',
    effectsPenaltyUntil: 'Lower ranking until {date}',
    effectsConfirm: 'Must now confirm each booking',
    noteLabel: 'Decision (required)',
    notePlaceholder: 'For example: the provider did not warn the client, warning given',
    noteRequired: 'Write the decision before closing the report.',
    resolve: 'Close: report upheld',
    reject: 'Close: report rejected',
    closedToast: 'Report closed',
    errors: {
      network: 'Cannot reach the server. Check the connection.',
      notInReport: 'This person is not part of the booking of this report.',
      notFound: 'This report or this person no longer exists.',
      transition: 'Another admin has already handled this report.',
      validation: 'A field is too long or missing.',
      other: 'The action could not be done. Try again.',
    },
  },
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
  decision: {
    title: 'القرار',
    closed: 'هذا البلاغ مغلق: تم اتخاذ القرار.',
    otherSideTitle: 'رواية الطرف الآخر',
    otherSide:
      'اطلب روايته من {side} ({name}) بالهاتف أو برسالة، ثم اكتب جوابه في القرار. لا يوجد بعد زر في التطبيق لطلبها.',
    otherSideUnknown: 'صاحب البلاغ غير معروف: اطلب رواية الطرفين بالهاتف أو برسالة.',
    warningTitle: 'إنذار (اختياري)',
    warningWho: 'الشخص المُنذَر',
    warningReason: 'السبب',
    severity: 'الخطورة',
    severityNormal: 'عادية',
    severitySerious: 'خطيرة',
    warningNote: 'ملاحظة الإنذار (اختيارية)',
    giveWarning: 'توجيه الإنذار',
    warningGiven: 'تم تسجيل الإنذار.',
    noUser: 'هذا الشخص غير معروف: لا يمكن توجيه إنذار.',
    effectsRecent: 'الإنذارات في الأشهر الثلاثة الأخيرة: {n}',
    effectsSuspendedUntil: 'الحساب موقوف إلى غاية {date}',
    effectsSuspendedForever: 'الحساب موقوف إلى أن يقرر المشرف',
    effectsPenaltyUntil: 'ترتيب أدنى إلى غاية {date}',
    effectsConfirm: 'يجب عليه الآن تأكيد كل حجز',
    noteLabel: 'القرار (إجباري)',
    notePlaceholder: 'مثلًا: الحرفي لم يُعلم الحريف، تم توجيه إنذار',
    noteRequired: 'اكتب القرار قبل إغلاق البلاغ.',
    resolve: 'إغلاق: البلاغ في محله',
    reject: 'إغلاق: البلاغ مرفوض',
    closedToast: 'تم إغلاق البلاغ',
    errors: {
      network: 'تعذّر الاتصال بالخادم. تحقق من الاتصال.',
      notInReport: 'هذا الشخص ليس طرفًا في حجز هذا البلاغ.',
      notFound: 'هذا البلاغ أو هذا الشخص لم يعد موجودًا.',
      transition: 'عالج مشرف آخر هذا البلاغ من قبل.',
      validation: 'أحد الحقول طويل جدًا أو ناقص.',
      other: 'تعذّر تنفيذ الإجراء. أعد المحاولة.',
    },
  },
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
