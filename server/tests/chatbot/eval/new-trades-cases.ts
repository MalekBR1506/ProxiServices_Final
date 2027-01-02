// Realistic client messages for the 8 trades that the trade requests (M25) added to the seed: gardening,
// masonry, tiling, heating, ironwork, aluminium-joinery, moving and satellite-tv. Each case says the
// trade the keyword fallback must find, or null when no trade must be found. `group` is the way the
// message is written. The derja spellings come from how people write (3 = ع, 7 = ح, 9 = ق, 5 = خ, 8 = غ).
// The multilingual set of all trades is on the chatbot branch (tests/chatbot/eval/cases.ts, #69); this
// file only covers the new trades so that it can run on this branch alone.

export type NewTradeGroup = 'fr' | 'en' | 'ar' | 'derjaAr' | 'derjaLatin' | 'mixed' | 'noTrade';

export type NewTradeCase = Readonly<{
  text: string;
  group: NewTradeGroup;
  expected: string | null;
}>;

const c = (group: NewTradeGroup, expected: string | null, ...texts: string[]): NewTradeCase[] =>
  texts.map((text) => ({ text, group, expected }));

export const NEW_TRADE_CASES: readonly NewTradeCase[] = [
  // ---------- French ----------
  ...c(
    'fr',
    'gardening',
    'Je cherche un jardinier pour tailler la haie',
    'Il faut tondre la pelouse du jardin ce week-end',
    "Quelqu'un pour entretenir mon jardin chaque mois",
  ),
  ...c(
    'fr',
    'masonry',
    'Je cherche un maçon pour monter un mur de clôture',
    'Il faut couler une dalle en béton devant la maison',
    'Un maçon pour agrandir la terrasse',
  ),
  ...c(
    'fr',
    'tiling',
    'Je veux poser du carrelage dans le salon',
    'Un carreleur pour refaire la salle de bain',
    'Il faut changer les carreaux cassés de la cuisine',
  ),
  ...c(
    'fr',
    'heating',
    'Mon chauffage ne marche plus',
    'Le radiateur du salon reste froid',
    'Je veux installer une chaudière à gaz',
  ),
  ...c(
    'fr',
    'ironwork',
    'Je veux un portail en fer forgé',
    'Un ferronnier pour une grille de fenêtre',
    'Il me faut une rampe en fer pour mon escalier',
  ),
  ...c(
    'fr',
    'aluminium-joinery',
    'Je cherche un menuisier aluminium pour des fenêtres',
    "Installation d'une baie vitrée en aluminium",
    'Je veux changer ma porte coulissante en aluminium',
  ),
  ...c(
    'fr',
    'moving',
    'Je cherche une entreprise de déménagement',
    'Il me faut un déménageur pour samedi',
    'Je dois transporter mes meubles vers un nouvel appartement',
  ),
  ...c(
    'fr',
    'satellite-tv',
    'Il faut installer une parabole',
    'Ma parabole ne capte plus les chaînes',
    'Je veux brancher un décodeur et régler les chaînes tv',
  ),

  // ---------- English ----------
  ...c(
    'en',
    'gardening',
    'I need a gardener to trim the hedge',
    'Someone to mow the lawn every week',
    'Looking for garden maintenance',
  ),
  ...c(
    'en',
    'masonry',
    'I need a mason to build a wall',
    'Looking for a bricklayer for my terrace',
    'Need concrete work in the yard',
  ),
  ...c(
    'en',
    'tiling',
    'I want new tiles in my kitchen',
    'Need a tiler for the bathroom floor',
    'Who can lay ceramic tiles in the hall?',
  ),
  ...c(
    'en',
    'heating',
    'My heating does not work anymore',
    'The radiator is cold',
    'I want a gas boiler installed',
  ),
  ...c(
    'en',
    'ironwork',
    'I need a metal gate made',
    'Looking for a welder for a window grill',
    'I want an iron railing for the stairs',
  ),
  ...c(
    'en',
    'aluminium-joinery',
    'I need aluminium windows',
    'Installing a sliding aluminium door',
    'Looking for an aluminium window fitter',
  ),
  ...c(
    'en',
    'moving',
    'I need a moving company for Saturday',
    'Looking for movers to carry my furniture',
    'Need help to move to a new flat',
  ),
  ...c(
    'en',
    'satellite-tv',
    'My satellite dish is not working',
    'I want a satellite dish installed',
    'The tv channels stopped, I need a set top box set up',
  ),

  // ---------- Arabic (standard) ----------
  ...c('ar', 'gardening', 'أبحث عن بستاني لتقليم الحديقة', 'أريد قص العشب'),
  ...c('ar', 'masonry', 'أحتاج بناء لبناء جدار', 'أبحث عن عامل بناء للشرفة'),
  ...c('ar', 'tiling', 'أريد تركيب بلاط في المطبخ', 'أحتاج مبلط لأرضية الحمام'),
  ...c('ar', 'heating', 'التدفئة لا تعمل', 'سخان الماء معطل'),
  ...c('ar', 'ironwork', 'أريد باب حديد', 'أحتاج حداد لتركيب شباك حديدي'),
  ...c('ar', 'aluminium-joinery', 'أحتاج نوافذ ألمنيوم', 'تركيب باب ألمنيوم منزلق'),
  ...c('ar', 'moving', 'أحتاج شركة نقل أثاث', 'أبحث عن خدمة ترحيل أثاث ليوم السبت'),
  ...c('ar', 'satellite-tv', 'أريد تركيب طبق ستالايت', 'الطبق الهوائي لا يلتقط القنوات'),

  // ---------- Derja in Arabic letters ----------
  ...c('derjaAr', 'gardening', 'نحب واحد يقص الجنينة', 'نحب جنايني للجنينة'),
  ...c('derjaAr', 'masonry', 'نحب بناي يبنيلي حيط', 'نحب بناي للتراس'),
  ...c('derjaAr', 'tiling', 'نحب كارو في الكوزينة', 'نحب واحد يركب الكارو'),
  ...c('derjaAr', 'heating', 'السخان ما عادش يسخن', 'نحب واحد يصلحلي السخان'),
  ...c('derjaAr', 'ironwork', 'نحب حداد يعملي بورطاي', 'نحب حداد للشبابيك'),
  ...c('derjaAr', 'aluminium-joinery', 'نحب ألمنيوم للشبابيك', 'نحب واحد يركبلي ألمنيوم'),
  ...c('derjaAr', 'moving', 'نحب تنقيل الأثاث', 'نحب ناس تنقلي الدار نهار السبت'),
  ...c('derjaAr', 'satellite-tv', 'نحب واحد يركبلي بارابول', 'البارابول ما عادش يلقط'),

  // ---------- Derja in Latin letters ----------
  ...c(
    'derjaLatin',
    'gardening',
    'n7eb jnayni yqass el jnina',
    'n7eb wa7ed yo9ossli el 7ouch mtaa el jnina',
    'el jnina t7ebb jardinier',
  ),
  ...c(
    'derjaLatin',
    'masonry',
    'n7eb bennay yebnili 7it',
    'n7eb maçon lel terrasse',
    'n7eb bennay ysal7li el 7it',
  ),
  ...c(
    'derjaLatin',
    'tiling',
    'n7eb carreleur lel koujina',
    'n7eb nrakkeb carrelage fel 7ammem',
    'n7eb wa7ed yrakkeb el carro',
  ),
  ...c(
    'derjaLatin',
    'heating',
    'el chauffage ma 3adech ye5dem',
    'el radiateur ma 3adech yes5an',
    'n7eb wa7ed ysal7li el chaudiere',
  ),
  ...c(
    'derjaLatin',
    'ironwork',
    'n7eb 7added ya3mel portail',
    'n7eb 7added lel chebabek',
    'n7eb ferronnier ya3mel grille',
  ),
  ...c(
    'derjaLatin',
    'aluminium-joinery',
    'n7eb aluminium lel chebabek',
    'n7eb wa7ed yrakkeb aluminium',
    'n7eb menuisier aluminium',
  ),
  ...c(
    'derjaLatin',
    'moving',
    'n7eb tanqil lel athath',
    'n7eb nass yen9lou el dar nhar essebt',
    'n7eb demenagement lel dar',
  ),
  ...c(
    'derjaLatin',
    'satellite-tv',
    'n7eb wa7ed yrakkeb parabole',
    'el parabole ma 3adetch tel9at',
    'n7eb decodeur lel tv',
  ),

  // ---------- Mixed languages ----------
  ...c('mixed', 'gardening', 'Salut, n7eb jardinier pour tailler la haie'),
  ...c('mixed', 'masonry', 'Bonjour, I need un maçon pour le mur'),
  ...c('mixed', 'tiling', 'Salam, je veux poser carrelage fel salon'),
  ...c('mixed', 'heating', 'Bonsoir, el radiateur ma yes5anech'),
  ...c('mixed', 'ironwork', 'Hello, n7eb ferronnier pour un portail'),
  ...c('mixed', 'aluminium-joinery', 'Salut, fenetres aluminium lel dar'),
  ...c('mixed', 'moving', 'Bonjour, besoin de déménagement nhar essebt'),
  ...c('mixed', 'satellite-tv', 'Salam, el parabole ma te5demch'),

  // ---------- No trade: must not pick a new trade by mistake ----------
  ...c(
    'noTrade',
    null,
    'Bonjour',
    'Merci beaucoup',
    'Hello, how does the app work?',
    'Combien coûte un abonnement ?',
    'Ou est ma réservation ?',
    'مرحبا',
    'آش الأخبار',
    'n7eb nbaddel el mot de passe',
    'Quel temps fait-il demain à Tunis ?',
    'I want to delete my account',
    'Le prestataire est en retard',
    'Je veux voir mes avis',
  ),
];
