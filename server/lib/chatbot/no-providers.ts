import { dominantScript } from './reply-script';
import type { ChatReply } from './types';

// The reply when the assistant wants to show providers and the search finds none. The model writes its
// reply BEFORE the search ("Hethom el plombiers elli 9rab lik..."), so the server never trusts it for this case:
// it says that nothing was found, in the language and the letters of the answer. Fixed texts, no model.
export const NO_PROVIDER_REPLY = {
  derjaLatin: 'Fhemtek. Tawa ma l9ina hatta we7ed mawjoud 9rib lik. Jarreb ba3d chwaya.',
  derjaArabic: 'فهمتك. توا ما لقينا حتى واحد موجود قريب ليك. جرّب بعد شوية.',
  fr: "J'ai bien compris. Je ne trouve aucun prestataire disponible près de vous pour le moment. Réessayez un peu plus tard.",
  en: "Got it. I can't find any provider near you right now. Please try again a little later.",
} as const;

// Derja and standard Arabic follow the letters of the reply: Arabic letters get the Arabic text, anything
// else the Latin one. French and English have one text each.
export function noProviderReply(language: ChatReply['language'], reply: string): string {
  if (language === 'fr') return NO_PROVIDER_REPLY.fr;
  if (language === 'en') return NO_PROVIDER_REPLY.en;
  const arabic = language === 'ar' || dominantScript(reply) === 'arabic';
  return arabic ? NO_PROVIDER_REPLY.derjaArabic : NO_PROVIDER_REPLY.derjaLatin;
}
