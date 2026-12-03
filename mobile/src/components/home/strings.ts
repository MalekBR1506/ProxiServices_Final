// French texts of the home screen. There is no i18n setup yet (mobile/src/i18n/ is planned), so the
// texts live in this one file. When i18n lands, each entry becomes a key in fr.json, ar.json, en.json.

export const HOME_LOCALE = 'fr-FR';

export const homeStrings = {
  greetingMorning: 'Bonjour',
  greetingEvening: 'Bonsoir',
  headlineLines: ['Des mains sûres', 'pour votre maison.'],
  findCraftsman: 'Trouver un artisan',
  findCraftsmanHint: "Ouvre l'onglet Chercher",
  logo: 'ProxiService',
  locationLabel: 'Votre zone',
  assistantTitle: "Qu'est-ce qui ne va pas ?",
  assistantSubtitle: "Décrivez-le, on trouve l'artisan",
  assistantHint: "Ouvre l'assistant",
  // Placeholder until the assistant screen exists (Malek's M10).
  assistantSoon: "L'assistant arrive bientôt.",
  trustTitle: 'Vérifiés un par un.',
  trustLead:
    'Identité, diplômes et avis contrôlés avant la première mission. Le prix est annoncé avant la visite.',
  trustVerified: 'artisans vérifiés',
  trustRating: 'note moyenne',
  trustResponse: 'min pour répondre',
} as const;
