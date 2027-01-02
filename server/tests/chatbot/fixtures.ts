import type { CategorySlug, ChatLanguage, Urgency } from '../../lib/chatbot/types';

// Messages of clients, in the five ways people write to the chatbot (docs/chatbot.md, "Examples"), with
// what the bot must understand. Shared by the tests of the chatbot: the same list is checked against the
// keyword fallback and sent through the route, so a change of behaviour shows in one place.
//
//  - `group`: how the message is written (the script). `derjaAr` / `derjaLatin` are Tunisian derja in
//    Arabic letters / in Latin letters ("3andi", "kahraba", "robinet").
//  - `category`: the slug of prisma/seed.ts, or null when no trade fits (an emergency).
//  - `urgency`: `urgent` for a danger (gas, fire, sparks), `normal` for a usual request. `low` is left
//    out on purpose: only a model can tell it, the keyword fallback never does.
//  - `language`: the language of the answer; `derja` for both derja scripts.

export type FixtureGroup = 'fr' | 'ar' | 'derjaAr' | 'derjaLatin' | 'en';

export type Fixture = {
  id: string;
  group: FixtureGroup;
  message: string;
  category: CategorySlug | null;
  urgency: Extract<Urgency, 'normal' | 'urgent'>;
  language: ChatLanguage;
};

export const FIXTURES: readonly Fixture[] = [
  // French
  {
    id: 'fr-plumbing',
    group: 'fr',
    message: "Bonjour, j'ai une fuite d'eau sous l'évier de la cuisine",
    category: 'plumbing',
    urgency: 'normal',
    language: 'fr',
  },
  {
    id: 'fr-ac',
    group: 'fr',
    message: "Ma climatisation ne refroidit plus depuis ce matin, j'ai besoin d'un technicien",
    category: 'ac-repair',
    urgency: 'normal',
    language: 'fr',
  },
  {
    id: 'fr-cleaning',
    group: 'fr',
    message: "Je cherche une femme de ménage pour nettoyer mon appartement avant l'été",
    category: 'cleaning',
    urgency: 'normal',
    language: 'fr',
  },
  {
    id: 'fr-gas',
    group: 'fr',
    message: 'Il y a une odeur de gaz dans la cuisine',
    category: null,
    urgency: 'urgent',
    language: 'fr',
  },

  // Standard Arabic
  {
    id: 'ar-plumbing',
    group: 'ar',
    message: 'أحتاج إلى سباك لإصلاح تسرب في الحنفية',
    category: 'plumbing',
    urgency: 'normal',
    language: 'ar',
  },
  {
    id: 'ar-ac',
    group: 'ar',
    message: 'المكيف في غرفة النوم لا يعمل',
    category: 'ac-repair',
    urgency: 'normal',
    language: 'ar',
  },
  {
    id: 'ar-electricity',
    group: 'ar',
    message: 'أريد كهربائي لتغيير المأخذ في الصالون',
    category: 'electricity',
    urgency: 'normal',
    language: 'ar',
  },
  {
    id: 'ar-gas',
    group: 'ar',
    message: 'رائحة غاز في المطبخ',
    category: null,
    urgency: 'urgent',
    language: 'ar',
  },

  // Derja in Arabic letters
  {
    id: 'derja-ar-electricity',
    group: 'derjaAr',
    message: 'عندي مشكل في الضو في الدار',
    category: 'electricity',
    urgency: 'normal',
    language: 'derja',
  },
  {
    id: 'derja-ar-plumbing',
    group: 'derjaAr',
    message: 'الروبيني في الكوزينة يقطر برشا',
    category: 'plumbing',
    urgency: 'normal',
    language: 'derja',
  },
  {
    id: 'derja-ar-painting',
    group: 'derjaAr',
    message: 'نحب صباغ باش يصبغلي الدار',
    category: 'painting',
    urgency: 'normal',
    language: 'derja',
  },
  {
    id: 'derja-ar-gas',
    group: 'derjaAr',
    message: 'فما ريحة غاز في الكوزينة',
    category: null,
    urgency: 'urgent',
    language: 'derja',
  },

  // Derja in Latin letters
  {
    id: 'derja-latin-plumbing',
    group: 'derjaLatin',
    message: '3andi mochkla fil robinet',
    category: 'plumbing',
    urgency: 'normal',
    language: 'derja',
  },
  {
    id: 'derja-latin-electricity',
    group: 'derjaLatin',
    message: 'kahraba tfat fel dar, chnowa na3mel',
    category: 'electricity',
    urgency: 'normal',
    language: 'derja',
  },
  {
    id: 'derja-latin-ac',
    group: 'derjaLatin',
    message: 'el clim ma tbarrdech barcha',
    category: 'ac-repair',
    urgency: 'normal',
    language: 'derja',
  },
  {
    id: 'derja-latin-gas',
    group: 'derjaLatin',
    message: 'ri7et gaz fel cuisine',
    category: null,
    urgency: 'urgent',
    language: 'derja',
  },

  // English
  {
    id: 'en-plumbing',
    group: 'en',
    message: 'My kitchen sink is leaking and I need a plumber',
    category: 'plumbing',
    urgency: 'normal',
    language: 'en',
  },
  {
    id: 'en-electricity',
    group: 'en',
    message: 'I need an electrician to fix the wiring in my flat',
    category: 'electricity',
    urgency: 'normal',
    language: 'en',
  },
  {
    id: 'en-ac',
    group: 'en',
    message: 'The air conditioner in my living room is not cooling',
    category: 'ac-repair',
    urgency: 'normal',
    language: 'en',
  },
  {
    id: 'en-gas',
    group: 'en',
    message: 'I can smell gas in my kitchen, what should I do?',
    category: null,
    urgency: 'urgent',
    language: 'en',
  },
];
