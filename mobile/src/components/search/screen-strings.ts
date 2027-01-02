import type { AppLocale, PluralForm } from '@/lib/locale';

// Texts of the search screen in the three languages of the app ({n}, {rating}, {delegation} are
// replaced). The Arabic texts should be read by a native speaker before release.
export type ScreenStrings = {
  placeholder: string;
  back: string;
  clearField: string;
  filters: string;
  noteChip: string;
  nearChip: string;
  priceChip: string;
  sortLabels: { rating: string; price: string; distance: string };
  viewLabel: string;
  viewList: string;
  viewMap: string;
  count: Record<PluralForm, string>;
  inDelegation: string;
  map: {
    label: string;
    rating: string;
    noReviews: string;
    viewProfile: string;
    openProfile: string;
    onMap: string;
    missing: string;
    nearMe: string;
    nearMeLoading: string;
    nearDenied: string;
    nearBlocked: string;
    nearFailed: string;
    tiltTo3d: string;
    tiltTo2d: string;
    cluster: string;
  };
  loading: string;
  emptyTitle: string;
  emptyText: string;
  // "Je ne trouve pas mon besoin" (R30): the link of the empty search, and its form.
  needLink: string;
  need: {
    title: string;
    intro: string;
    textLabel: string;
    textPlaceholder: string;
    governorateLabel: string;
    governoratePlaceholder: string;
    governorateNone: string;
    send: string;
    back: string;
    doneTitle: string;
    doneText: string;
    doneButton: string;
    problems: { empty: string; tooLong: string; noLetter: string };
    errors: {
      network: string;
      login: string;
      clientsOnly: string;
      tooMany: string;
      invalid: string;
      other: string;
    };
  };
  resetFilters: string;
  error: string;
  retry: string;
  recentTitle: string;
  recentClear: string;
  recentClearLabel: string;
  recentRow: string;
  loadingMore: string;
  moreError: string;
  position: {
    loading: string;
    denied: string;
    blocked: string;
    failed: string;
    allow: string;
    settings: string;
  };
  sheet: {
    title: string;
    close: string;
    category: string;
    delegation: string;
    radius: string;
    sort: string;
    sortDefault: string;
    radiusAny: string;
    radiusOption: string;
    apply: string;
    reset: string;
  };
};

export const searchScreenStrings: Record<AppLocale, ScreenStrings> = {
  fr: {
    placeholder: 'Rechercher un artisan',
    back: 'Retour',
    clearField: 'Effacer la recherche',
    filters: 'Filtres',
    noteChip: 'Note {rating}+',
    nearChip: 'Moins de {n} km',
    priceChip: 'Prix',
    sortLabels: { rating: 'Mieux notés', price: 'Prix bas', distance: 'Plus proches' },
    viewLabel: 'Affichage',
    viewList: 'Liste',
    viewMap: 'Carte',
    count: {
      zero: 'Aucun artisan',
      one: '1 artisan',
      two: '{n} artisans',
      few: '{n} artisans',
      other: '{n} artisans',
    },
    inDelegation: 'à {delegation}',
    map: {
      label: 'Carte des artisans',
      rating: '{rating} · {n} avis',
      noReviews: 'Pas encore d’avis',
      viewProfile: 'Voir le profil',
      openProfile: 'Ouvrir le profil de {name}',
      onMap: '{count} sur la carte',
      missing: 'dont {n} sans position',
      nearMe: 'Près de moi',
      nearMeLoading: 'Recherche de votre position…',
      nearDenied: 'Position refusée : la carte reste utilisable.',
      nearBlocked: 'Position bloquée : activez-la dans les réglages pour utiliser « Près de moi ».',
      nearFailed: 'Votre position est introuvable pour le moment.',
      tiltTo3d: 'Vue 3D',
      tiltTo2d: 'Vue 2D',
      cluster: '{n} artisans groupés, toucher pour zoomer',
    },
    loading: 'Recherche en cours',
    emptyTitle: 'Aucun artisan trouvé',
    emptyText: 'Essayez d’autres mots ou retirez un filtre.',
    needLink: 'Je ne trouve pas mon besoin',
    need: {
      title: 'Je ne trouve pas mon besoin',
      intro:
        'Dites-nous avec vos mots ce que vous cherchez. Nous regardons les demandes pour ajouter les métiers qui manquent.',
      textLabel: 'Votre besoin',
      textPlaceholder: 'Par exemple : fixer une étagère au mur',
      governorateLabel: 'Gouvernorat (facultatif)',
      governoratePlaceholder: 'Choisir un gouvernorat',
      governorateNone: 'Sans gouvernorat',
      send: 'Envoyer ma demande',
      back: 'Retour',
      doneTitle: 'Demande enregistrée',
      doneText: 'Merci. Votre besoin est noté : il nous aide à trouver les artisans qui manquent.',
      doneButton: 'Revenir à la recherche',
      problems: {
        empty: 'Écrivez votre besoin.',
        tooLong: 'Écrivez 200 caractères au plus.',
        noLetter: 'Écrivez votre besoin avec des mots.',
      },
      errors: {
        network: 'Impossible de joindre le serveur. Vérifiez la connexion.',
        login: 'Connectez-vous pour envoyer votre demande.',
        clientsOnly: 'Seul un compte client peut envoyer une demande.',
        tooMany: 'Vous avez envoyé beaucoup de demandes. Réessayez dans une heure.',
        invalid: 'Cette demande ne peut pas être envoyée. Vérifiez le texte.',
        other: "La demande n'a pas pu être envoyée. Réessayez.",
      },
    },
    resetFilters: 'Réinitialiser les filtres',
    error: 'Impossible de charger les artisans.',
    retry: 'Réessayer',
    recentTitle: 'Recherches récentes',
    recentClear: 'Effacer',
    recentClearLabel: 'Effacer les recherches récentes',
    recentRow: 'Rechercher à nouveau : {q}',
    loadingMore: 'Chargement des artisans suivants',
    moreError: 'Impossible de charger la suite.',
    position: {
      loading: 'Recherche de votre position…',
      denied: 'Autorisez la position pour filtrer ou trier par distance.',
      blocked: 'La position est refusée. Activez-la dans les réglages pour filtrer par distance.',
      failed: 'Votre position est introuvable pour le moment.',
      allow: 'Autoriser',
      settings: 'Ouvrir les réglages',
    },
    sheet: {
      title: 'Filtres',
      close: 'Fermer',
      category: 'Métier',
      delegation: 'Quartier',
      radius: 'Rayon',
      sort: 'Tri',
      sortDefault: 'Par défaut',
      radiusAny: 'Sans limite',
      radiusOption: '{n} km',
      apply: 'Appliquer',
      reset: 'Réinitialiser',
    },
  },
  en: {
    placeholder: 'Search for an artisan',
    back: 'Back',
    clearField: 'Clear the search',
    filters: 'Filters',
    noteChip: 'Rating {rating}+',
    nearChip: 'Under {n} km',
    priceChip: 'Price',
    sortLabels: { rating: 'Top rated', price: 'Lowest price', distance: 'Nearest' },
    viewLabel: 'View',
    viewList: 'List',
    viewMap: 'Map',
    count: {
      zero: 'No artisans',
      one: '1 artisan',
      two: '{n} artisans',
      few: '{n} artisans',
      other: '{n} artisans',
    },
    inDelegation: 'in {delegation}',
    map: {
      label: 'Map of artisans',
      rating: '{rating} · {n} reviews',
      noReviews: 'No reviews yet',
      viewProfile: 'View profile',
      openProfile: 'Open the profile of {name}',
      onMap: '{count} on the map',
      missing: '{n} without a position',
      nearMe: 'Near me',
      nearMeLoading: 'Finding your position…',
      nearDenied: 'Position refused: the map still works.',
      nearBlocked: 'Position blocked: turn it on in the settings to use “Near me”.',
      nearFailed: 'Your position cannot be found right now.',
      tiltTo3d: '3D view',
      tiltTo2d: '2D view',
      cluster: '{n} artisans grouped, tap to zoom in',
    },
    loading: 'Searching',
    emptyTitle: 'No artisans found',
    emptyText: 'Try other words or remove a filter.',
    needLink: "I can't find what I need",
    need: {
      title: "I can't find what I need",
      intro:
        'Tell us in your own words what you are looking for. We read the requests to add the trades that are missing.',
      textLabel: 'What you need',
      textPlaceholder: 'For example: fix a shelf to the wall',
      governorateLabel: 'Governorate (optional)',
      governoratePlaceholder: 'Choose a governorate',
      governorateNone: 'No governorate',
      send: 'Send my request',
      back: 'Back',
      doneTitle: 'Request saved',
      doneText: 'Thank you. Your need is noted: it helps us find the providers that are missing.',
      doneButton: 'Back to the search',
      problems: {
        empty: 'Write what you need.',
        tooLong: 'Write 200 characters at most.',
        noLetter: 'Write what you need with words.',
      },
      errors: {
        network: 'Cannot reach the server. Check the connection.',
        login: 'Log in to send your request.',
        clientsOnly: 'Only a client account can send a request.',
        tooMany: 'You sent many requests. Try again in an hour.',
        invalid: 'This request cannot be sent. Check the text.',
        other: 'The request could not be sent. Try again.',
      },
    },
    resetFilters: 'Reset the filters',
    error: 'Could not load the artisans.',
    retry: 'Try again',
    recentTitle: 'Recent searches',
    recentClear: 'Clear',
    recentClearLabel: 'Clear recent searches',
    recentRow: 'Search again: {q}',
    loadingMore: 'Loading more artisans',
    moreError: 'Could not load more.',
    position: {
      loading: 'Finding your position…',
      denied: 'Allow your position to filter or sort by distance.',
      blocked: 'Your position is refused. Turn it on in the settings to filter by distance.',
      failed: 'Your position can not be found right now.',
      allow: 'Allow',
      settings: 'Open settings',
    },
    sheet: {
      title: 'Filters',
      close: 'Close',
      category: 'Trade',
      delegation: 'Area',
      radius: 'Distance',
      sort: 'Sort by',
      sortDefault: 'Default',
      radiusAny: 'Any distance',
      radiusOption: '{n} km',
      apply: 'Apply',
      reset: 'Reset',
    },
  },
  ar: {
    placeholder: 'ابحث عن حرفي أو مهنة',
    back: 'رجوع',
    clearField: 'مسح البحث',
    filters: 'تصفية',
    noteChip: 'تقييم {rating}+',
    nearChip: 'أقل من {n} كم',
    priceChip: 'السعر',
    sortLabels: { rating: 'الأعلى تقييمًا', price: 'الأقل سعرًا', distance: 'الأقرب' },
    viewLabel: 'طريقة العرض',
    viewList: 'قائمة',
    viewMap: 'خريطة',
    count: {
      zero: 'لا يوجد حرفيون',
      one: 'حرفي واحد',
      two: 'حرفيان',
      few: '{n} حرفيين',
      other: '{n} حرفيًا',
    },
    inDelegation: 'في {delegation}',
    map: {
      label: 'خريطة الحرفيين',
      rating: '{rating} · {n} تقييم',
      noReviews: 'لا توجد تقييمات بعد',
      viewProfile: 'عرض الملف',
      openProfile: 'فتح ملف {name}',
      onMap: '{count} على الخريطة',
      missing: 'منها {n} بدون موقع',
      nearMe: 'بالقرب مني',
      nearMeLoading: 'جارٍ تحديد موقعك…',
      nearDenied: 'تم رفض الموقع: الخريطة تعمل مع ذلك.',
      nearBlocked: 'الموقع محظور: فعّله من الإعدادات لاستعمال «بالقرب مني».',
      nearFailed: 'تعذّر تحديد موقعك حاليًا.',
      tiltTo3d: 'عرض 3D',
      tiltTo2d: 'عرض 2D',
      cluster: '{n} حرفيين مجمّعين، المس للتكبير',
    },
    loading: 'جارٍ البحث',
    emptyTitle: 'لم يتم العثور على حرفيين',
    emptyText: 'جرّب كلمات أخرى أو أزل أحد المرشحات.',
    needLink: 'لا أجد ما أحتاجه',
    need: {
      title: 'لا أجد ما أحتاجه',
      intro: 'قل لنا بكلماتك ما تبحث عنه. نقرأ الطلبات لإضافة المهن الناقصة.',
      textLabel: 'حاجتك',
      textPlaceholder: 'مثلًا: تثبيت رف على الحائط',
      governorateLabel: 'الولاية (اختياري)',
      governoratePlaceholder: 'اختر ولاية',
      governorateNone: 'بدون ولاية',
      send: 'إرسال طلبي',
      back: 'رجوع',
      doneTitle: 'تم تسجيل الطلب',
      doneText: 'شكرًا. تم تسجيل حاجتك: تساعدنا على إيجاد الحرفيين الناقصين.',
      doneButton: 'العودة إلى البحث',
      problems: {
        empty: 'اكتب حاجتك.',
        tooLong: 'اكتب 200 حرف على الأكثر.',
        noLetter: 'اكتب حاجتك بالكلمات.',
      },
      errors: {
        network: 'تعذّر الاتصال بالخادم. تحقق من الاتصال.',
        login: 'سجّل الدخول لإرسال طلبك.',
        clientsOnly: 'يمكن لحساب حريف فقط إرسال طلب.',
        tooMany: 'أرسلت طلبات كثيرة. أعد المحاولة بعد ساعة.',
        invalid: 'لا يمكن إرسال هذا الطلب. تحقق من النص.',
        other: 'تعذّر إرسال الطلب. أعد المحاولة.',
      },
    },
    resetFilters: 'إعادة ضبط المرشحات',
    error: 'تعذّر تحميل الحرفيين.',
    retry: 'إعادة المحاولة',
    recentTitle: 'عمليات البحث الأخيرة',
    recentClear: 'مسح',
    recentClearLabel: 'مسح عمليات البحث الأخيرة',
    recentRow: 'ابحث مرة أخرى: {q}',
    loadingMore: 'جارٍ تحميل المزيد من الحرفيين',
    moreError: 'تعذّر تحميل المزيد.',
    position: {
      loading: 'جارٍ تحديد موقعك…',
      denied: 'اسمح بتحديد الموقع للتصفية أو الترتيب حسب المسافة.',
      blocked: 'تم رفض الموقع. فعّله من الإعدادات للتصفية حسب المسافة.',
      failed: 'تعذّر تحديد موقعك حاليًا.',
      allow: 'السماح',
      settings: 'فتح الإعدادات',
    },
    sheet: {
      title: 'المرشحات',
      close: 'إغلاق',
      category: 'المهنة',
      delegation: 'المنطقة',
      radius: 'النطاق',
      sort: 'الترتيب',
      sortDefault: 'افتراضي',
      radiusAny: 'بدون حد',
      radiusOption: '{n} كم',
      apply: 'تطبيق',
      reset: 'إعادة ضبط',
    },
  },
};
