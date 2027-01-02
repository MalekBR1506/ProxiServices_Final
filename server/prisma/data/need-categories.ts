// The "Petits travaux" trade (R30): small jobs that fit no other trade (hang a shelf, fix a door handle,
// put up curtains). The search shows "Je ne trouve pas mon besoin" when it finds nothing, and this trade
// is where such small jobs can be listed. The seed upserts it by slug like the other trades.
//
// It is kept apart from prisma/data/categories.ts on purpose: the static slugs of the chatbot
// (lib/chatbot/types.ts, CATEGORY_SLUGS) must match that file, and the chatbot already reads every trade
// of the table from the database (lib/chatbot/trades.ts), like a trade an admin creates. Adding keywords
// for it to the chatbot is Malek's choice (patch in ../patches/r30-chatbot-small-jobs.patch).
export const needCategories = [
  {
    slug: 'small-jobs',
    nameFr: 'Petits travaux',
    nameAr: 'أشغال صغيرة',
    nameEn: 'Small jobs',
    icon: 'construct',
  },
];
