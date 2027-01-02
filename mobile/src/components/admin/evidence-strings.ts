import type { Outcome, ResponseStatus } from '@/lib/evidence';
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
  // The report the screen was opened for is missing from the link (?reportId=).
  missingReport: string;
  decision: {
    title: string;
    closed: string;
    decided: string;
    decidedOn: string;
    outcomeLabel: string;
    outcomes: Record<Outcome, string>;
    outcomeHelp: Record<Outcome, string>;
    who: string;
    reasonLabel: string;
    reasonPlaceholder: string;
    reasonHelp: string;
    reasonTooShort: string;
    submit: string;
    closedToast: string;
    noUser: string;
    effectsRecent: string;
    effectsSuspendedUntil: string;
    effectsSuspendedForever: string;
    effectsPenaltyUntil: string;
    effectsConfirm: string;
    errors: {
      network: string;
      notInReport: string;
      notFound: string;
      transition: string;
      validation: string;
      other: string;
    };
  };
  // The version of the person the report is about (GET evidence, `case`).
  version: {
    title: string;
    who: string;
    deadline: string;
    status: Record<ResponseStatus, string>;
    sentOn: string;
    noText: string;
    photos: string;
    photo: string;
    photoHint: string;
    photoUnsafe: string;
    noCase: string;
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
  missingReport: 'Ouvrez ces preuves depuis un signalement : le numéro du signalement manque.',
  decision: {
    title: 'Décision',
    closed: 'Ce signalement est clos : la décision a déjà été prise.',
    decided: 'Décision : {outcome}',
    decidedOn: 'Le {date}',
    outcomeLabel: 'Issue',
    outcomes: {
      NO_ACTION: 'Aucune suite',
      WARNING: 'Avertissement',
      CREDIT: 'Geste commercial',
      SUSPENSION: 'Suspension',
    },
    outcomeHelp: {
      NO_ACTION: 'Le signalement est rejeté.',
      WARNING: 'Un avertissement normal : 3 en 3 mois suspendent le compte 7 jours.',
      CREDIT: 'Seulement noté : l’application n’a pas de paiement, rien n’est remboursé.',
      SUSPENSION:
        'Un avertissement grave : le compte reste suspendu jusqu’à ce qu’un administrateur le rétablisse.',
    },
    who: 'Personne concernée',
    reasonLabel: 'Motif de la décision (obligatoire)',
    reasonPlaceholder: 'Par exemple : l’artisan n’est pas venu et n’a pas prévenu',
    reasonHelp: 'Les deux personnes recevront l’issue et ce motif (5 à 500 caractères).',
    reasonTooShort: 'Écrivez au moins 5 caractères.',
    submit: 'Enregistrer la décision',
    closedToast: 'Décision enregistrée',
    noUser: 'Cette personne n’est pas connue : choisissez l’autre.',
    effectsRecent: 'Avertissements ces 3 derniers mois : {n}',
    effectsSuspendedUntil: "Compte suspendu jusqu'au {date}",
    effectsSuspendedForever: "Compte suspendu jusqu'à décision d'un administrateur",
    effectsPenaltyUntil: "Classement pénalisé jusqu'au {date}",
    effectsConfirm: 'Doit maintenant confirmer chaque réservation',
    errors: {
      network: 'Impossible de joindre le serveur. Vérifiez la connexion.',
      notInReport: 'Cette personne ne fait pas partie de la réservation de ce signalement.',
      notFound: "Ce signalement ou cette personne n'existe plus.",
      transition: 'Ce signalement a déjà été traité par un autre administrateur.',
      validation: 'Le motif est trop court, trop long ou manquant.',
      other: "L'action n'a pas pu être faite. Réessayez.",
    },
  },
  version: {
    title: 'Version de l’autre personne',
    who: '{side} : {name}',
    deadline: 'Réponse attendue avant le {date}',
    status: {
      ANSWERED: 'Réponse reçue',
      WAITING: 'En attente de sa réponse',
      NO_ANSWER: 'Pas de réponse',
    },
    sentOn: 'Envoyée le {date}',
    noText: 'Pas de texte.',
    photos: 'Photos',
    photo: 'Photo {n}',
    photoHint: 'Ouvre la photo dans le navigateur',
    photoUnsafe: 'Photo {n} : lien non sécurisé, non ouvert',
    noCase: 'Aucune version : ce signalement n’a pas de dossier.',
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
  missingReport: 'Open this evidence from a report: the report number is missing.',
  decision: {
    title: 'Decision',
    closed: 'This report is closed: the decision was already made.',
    decided: 'Decision: {outcome}',
    decidedOn: 'On {date}',
    outcomeLabel: 'Outcome',
    outcomes: {
      NO_ACTION: 'No action',
      WARNING: 'Warning',
      CREDIT: 'Goodwill gesture',
      SUSPENSION: 'Suspension',
    },
    outcomeHelp: {
      NO_ACTION: 'The report is rejected.',
      WARNING: 'A normal warning: 3 in 3 months suspend the account for 7 days.',
      CREDIT: 'Only recorded: the app has no payment, nothing is refunded.',
      SUSPENSION: 'A serious warning: the account stays suspended until an admin lifts it.',
    },
    who: 'Person concerned',
    reasonLabel: 'Reason for the decision (required)',
    reasonPlaceholder: 'For example: the provider did not come and did not warn the client',
    reasonHelp: 'Both people will receive the outcome and this reason (5 to 500 characters).',
    reasonTooShort: 'Write at least 5 characters.',
    submit: 'Save the decision',
    closedToast: 'Decision saved',
    noUser: 'This person is not known: choose the other one.',
    effectsRecent: 'Warnings in the last 3 months: {n}',
    effectsSuspendedUntil: 'Account suspended until {date}',
    effectsSuspendedForever: 'Account suspended until an admin decides',
    effectsPenaltyUntil: 'Lower ranking until {date}',
    effectsConfirm: 'Must now confirm each booking',
    errors: {
      network: 'Cannot reach the server. Check the connection.',
      notInReport: 'This person is not part of the booking of this report.',
      notFound: 'This report or this person no longer exists.',
      transition: 'Another admin has already handled this report.',
      validation: 'The reason is too short, too long or missing.',
      other: 'The action could not be done. Try again.',
    },
  },
  version: {
    title: 'The other person’s version',
    who: '{side}: {name}',
    deadline: 'Answer expected before {date}',
    status: {
      ANSWERED: 'Answer received',
      WAITING: 'Waiting for their answer',
      NO_ANSWER: 'No answer',
    },
    sentOn: 'Sent on {date}',
    noText: 'No text.',
    photos: 'Photos',
    photo: 'Photo {n}',
    photoHint: 'Opens the photo in the browser',
    photoUnsafe: 'Photo {n}: link not secure, not opened',
    noCase: 'No version: this report has no case file.',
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
  missingReport: 'افتح هذه الأدلة من بلاغ: رقم البلاغ ناقص.',
  decision: {
    title: 'القرار',
    closed: 'هذا البلاغ مغلق: تم اتخاذ القرار.',
    decided: 'القرار: {outcome}',
    decidedOn: 'في {date}',
    outcomeLabel: 'النتيجة',
    outcomes: {
      NO_ACTION: 'بدون إجراء',
      WARNING: 'إنذار',
      CREDIT: 'لفتة تجارية',
      SUSPENSION: 'إيقاف',
    },
    outcomeHelp: {
      NO_ACTION: 'يُرفض البلاغ.',
      WARNING: 'إنذار عادي: 3 إنذارات في 3 أشهر توقف الحساب 7 أيام.',
      CREDIT: 'يُسجَّل فقط: لا يوجد دفع في التطبيق ولا يُستردّ أي مبلغ.',
      SUSPENSION: 'إنذار خطير: يبقى الحساب موقوفًا حتى يرفعه مشرف.',
    },
    who: 'الشخص المعني',
    reasonLabel: 'سبب القرار (إجباري)',
    reasonPlaceholder: 'مثلًا: الحرفي لم يأتِ ولم يُعلم الحريف',
    reasonHelp: 'سيتلقى الشخصان النتيجة وهذا السبب (من 5 إلى 500 حرف).',
    reasonTooShort: 'اكتب 5 أحرف على الأقل.',
    submit: 'تسجيل القرار',
    closedToast: 'تم تسجيل القرار',
    noUser: 'هذا الشخص غير معروف: اختر الآخر.',
    effectsRecent: 'الإنذارات في الأشهر الثلاثة الأخيرة: {n}',
    effectsSuspendedUntil: 'الحساب موقوف إلى غاية {date}',
    effectsSuspendedForever: 'الحساب موقوف إلى أن يقرر المشرف',
    effectsPenaltyUntil: 'ترتيب أدنى إلى غاية {date}',
    effectsConfirm: 'يجب عليه الآن تأكيد كل حجز',
    errors: {
      network: 'تعذّر الاتصال بالخادم. تحقق من الاتصال.',
      notInReport: 'هذا الشخص ليس طرفًا في حجز هذا البلاغ.',
      notFound: 'هذا البلاغ أو هذا الشخص لم يعد موجودًا.',
      transition: 'عالج مشرف آخر هذا البلاغ من قبل.',
      validation: 'السبب قصير جدًا أو طويل جدًا أو ناقص.',
      other: 'تعذّر تنفيذ الإجراء. أعد المحاولة.',
    },
  },
  version: {
    title: 'رواية الشخص الآخر',
    who: 'المعني: {side}، {name}',
    deadline: 'الجواب منتظر قبل {date}',
    status: {
      ANSWERED: 'وصل الجواب',
      WAITING: 'في انتظار جوابه',
      NO_ANSWER: 'لا جواب',
    },
    sentOn: 'أُرسل في {date}',
    noText: 'لا يوجد نص.',
    photos: 'الصور',
    photo: 'صورة {n}',
    photoHint: 'يفتح الصورة في المتصفح',
    photoUnsafe: 'صورة {n}: رابط غير آمن، لم يُفتح',
    noCase: 'لا توجد رواية: هذا البلاغ ليس له ملف.',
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
