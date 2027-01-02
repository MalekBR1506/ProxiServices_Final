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
  sortLabels: { best: string; distance: string; rating: string; price: string };
  // The title of the sort row (R26).
  sortTitle: string;
  viewLabel: string;
  viewList: string;
  viewMap: string;
  count: Record<PluralForm, string>;
  // "près de La Marsa": the area of the searched point, from the answer of the server (R26).
  nearPlace: string;
  // The big category picker (R26): the label of the row and the first tile.
  categories: { label: string; all: string };
  location: {
    me: string;
    pin: string;
    pickOnMap: string;
    pinHint: string;
    pinLabel: string;
    outside: string;
  };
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
    location: string;
    locationAny: string;
    radius: string;
    sort: string;
    sortDefault: string;
    radiusAny: string;
    radiusOption: string;
    // The rating and price sliders (R26). {n} is the value.
    rating: string;
    ratingAny: string;
    ratingValue: string;
    price: string;
    priceAny: string;
    priceLow: string;
    priceHigh: string;
    priceAbove: string;
    priceUpTo: string;
    // The screen reader actions of a slider thumb.
    increase: string;
    decrease: string;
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
    sortLabels: {
      best: 'Meilleur choix',
      distance: 'Le plus proche',
      rating: 'Mieux notés',
      price: 'Moins cher',
    },
    sortTitle: 'Trier par',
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
    nearPlace: 'près de {area}',
    categories: { label: 'Métiers', all: 'Toutes' },
    location: {
      me: 'Ma position',
      pin: 'Repère sur la carte',
      pickOnMap: 'Choisir sur la carte',
      pinHint: 'Appuyez longuement sur la carte pour placer un repère.',
      pinLabel: 'Repère de la recherche',
      outside: 'Cette position est hors de Tunisie : choisissez un lieu en Tunisie.',
    },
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
      location: 'Lieu',
      locationAny: 'Partout',
      radius: 'Distance',
      sort: 'Tri',
      sortDefault: 'Par défaut',
      radiusAny: 'Sans limite',
      radiusOption: '{n} km',
      rating: 'Note',
      ratingAny: 'Toutes les notes',
      ratingValue: '{n} et plus',
      price: 'Prix',
      priceAny: 'Tous les prix',
      priceLow: 'Prix minimum',
      priceHigh: 'Prix maximum',
      priceAbove: '{n} et plus',
      priceUpTo: "Jusqu'à {n}",
      increase: 'Plus',
      decrease: 'Moins',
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
    sortLabels: {
      best: 'Best match',
      distance: 'Nearest',
      rating: 'Top rated',
      price: 'Lowest price',
    },
    sortTitle: 'Sort by',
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
    nearPlace: 'near {area}',
    categories: { label: 'Trades', all: 'All' },
    location: {
      me: 'My position',
      pin: 'Pin on the map',
      pickOnMap: 'Choose on the map',
      pinHint: 'Press and hold on the map to place a pin.',
      pinLabel: 'Search pin',
      outside: 'This position is outside Tunisia: choose a place in Tunisia.',
    },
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
      location: 'Place',
      locationAny: 'Anywhere',
      radius: 'Distance',
      sort: 'Sort by',
      sortDefault: 'Default',
      radiusAny: 'Any distance',
      radiusOption: '{n} km',
      rating: 'Rating',
      ratingAny: 'Any rating',
      ratingValue: '{n} and up',
      price: 'Price',
      priceAny: 'Any price',
      priceLow: 'Lowest price',
      priceHigh: 'Highest price',
      priceAbove: '{n} and up',
      priceUpTo: 'Up to {n}',
      increase: 'More',
      decrease: 'Less',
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
    sortLabels: {
      best: 'الاختيار الأفضل',
      distance: 'الأقرب',
      rating: 'الأعلى تقييمًا',
      price: 'الأقل سعرًا',
    },
    sortTitle: 'الترتيب حسب',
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
    nearPlace: 'قرب {area}',
    categories: { label: 'المهن', all: 'الكل' },
    location: {
      me: 'موقعي',
      pin: 'علامة على الخريطة',
      pickOnMap: 'اختر على الخريطة',
      pinHint: 'اضغط مطوّلًا على الخريطة لوضع علامة.',
      pinLabel: 'علامة البحث',
      outside: 'هذا الموقع خارج تونس: اختر مكانًا في تونس.',
    },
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
      location: 'المكان',
      locationAny: 'في كل مكان',
      radius: 'المسافة',
      sort: 'الترتيب',
      sortDefault: 'افتراضي',
      radiusAny: 'بدون حد',
      radiusOption: '{n} كم',
      rating: 'التقييم',
      ratingAny: 'كل التقييمات',
      ratingValue: '{n} فما فوق',
      price: 'السعر',
      priceAny: 'كل الأسعار',
      priceLow: 'أدنى سعر',
      priceHigh: 'أعلى سعر',
      priceAbove: '{n} فما فوق',
      priceUpTo: 'حتى {n}',
      increase: 'زيادة',
      decrease: 'نقصان',
      apply: 'تطبيق',
      reset: 'إعادة ضبط',
    },
  },
};
