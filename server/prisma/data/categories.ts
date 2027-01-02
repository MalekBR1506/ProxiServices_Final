// The trades of the app (table categories). The seed upserts them by slug. `icon` is an Ionicons name.
export const baseCategories = [
  { slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing', icon: 'water' },
  {
    slug: 'electricity',
    nameFr: 'Électricité',
    nameAr: 'كهرباء',
    nameEn: 'Electricity',
    icon: 'flash',
  },
  {
    slug: 'ac-repair',
    nameFr: 'Réparation de climatiseur',
    nameAr: 'إصلاح المكيفات',
    nameEn: 'AC repair',
    icon: 'snow',
  },
  { slug: 'carpentry', nameFr: 'Menuiserie', nameAr: 'نجارة', nameEn: 'Carpentry', icon: 'hammer' },
  {
    slug: 'painting',
    nameFr: 'Peinture',
    nameAr: 'دهان',
    nameEn: 'Painting',
    icon: 'color-palette',
  },
  { slug: 'cleaning', nameFr: 'Nettoyage', nameAr: 'تنظيف', nameEn: 'Cleaning', icon: 'sparkles' },
  {
    slug: 'locksmith',
    nameFr: 'Serrurerie',
    nameAr: 'حدادة وأقفال',
    nameEn: 'Locksmith',
    icon: 'key',
  },
  {
    slug: 'appliances',
    nameFr: 'Électroménager',
    nameAr: 'أجهزة منزلية',
    nameEn: 'Appliances',
    icon: 'tv',
  },
];

// Added with the trade requests (R21).
export const newCategories = [
  {
    slug: 'gardening',
    nameFr: 'Jardinage',
    nameAr: 'بستنة',
    nameEn: 'Gardening',
    icon: 'leaf',
  },
  {
    slug: 'masonry',
    nameFr: 'Maçonnerie',
    nameAr: 'بناء',
    nameEn: 'Masonry',
    icon: 'layers',
  },
  {
    slug: 'tiling',
    nameFr: 'Carrelage',
    nameAr: 'تبليط',
    nameEn: 'Tiling',
    icon: 'grid',
  },
  {
    slug: 'heating',
    nameFr: 'Chauffage et chauffe-eau',
    nameAr: 'تدفئة وسخانات الماء',
    nameEn: 'Heating and water heaters',
    icon: 'flame',
  },
  {
    slug: 'ironwork',
    nameFr: 'Ferronnerie',
    nameAr: 'أشغال الحديد',
    nameEn: 'Ironwork',
    icon: 'build',
  },
  {
    slug: 'aluminium-joinery',
    nameFr: 'Menuiserie aluminium',
    nameAr: 'نجارة الألمنيوم',
    nameEn: 'Aluminium joinery',
    icon: 'browsers',
  },
  {
    slug: 'moving',
    nameFr: 'Déménagement',
    nameAr: 'نقل الأثاث',
    nameEn: 'Moving',
    icon: 'cube',
  },
  {
    slug: 'satellite-tv',
    nameFr: 'Parabole et TV',
    nameAr: 'صحون لاقطة وتلفاز',
    nameEn: 'Satellite dish and TV',
    icon: 'radio',
  },
];

export const categories = [...baseCategories, ...newCategories];
