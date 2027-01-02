import { getAppLocale, pluralForm, type AppLocale, type PluralForm } from '@/lib/locale';

// "Mon lien" (task R34): the share link of the provider, from GET /api/provider/share. Until a public
// web page exists, the link opens the app on /p/<slug> (Linking.createURL makes the Expo Go address in
// Expo Go and proxiservice://p/<slug> in a build). No React here: tested in __tests__/share-link.test.ts.

export const MY_SHARE_PATH = '/api/provider/share';

// The same rule as the server (server/lib/share/slug.ts): a bad value never becomes a link.
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function readShareSlug(body: unknown): string | null {
  const share = shareOf(body);
  if (share === null) return null;
  const slug = share.slug;
  return typeof slug === 'string' && slug.length <= 64 && SLUG_PATTERN.test(slug) ? slug : null;
}

// How many clients came through the link; null when the answer does not say (the card hides the line).
export function readReferralCount(body: unknown): number | null {
  const count = shareOf(body)?.referralCount;
  return typeof count === 'number' && Number.isInteger(count) && count >= 0 ? count : null;
}

function shareOf(body: unknown): Record<string, unknown> | null {
  if (typeof body !== 'object' || body === null) return null;
  const share = (body as { share?: unknown }).share;
  return typeof share === 'object' && share !== null ? (share as Record<string, unknown>) : null;
}

// The path of the app that the link opens.
export function sharePath(slug: string): string {
  return `/p/${encodeURIComponent(slug)}`;
}

// The route of the server that tells which provider a link points to.
export function sharedProviderPath(slug: string): string {
  return `/api/share/${encodeURIComponent(slug)}`;
}

export function readSharedProviderId(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const id = (body as { providerId?: unknown }).providerId;
  return typeof id === 'string' && id !== '' ? id : null;
}

export type ShareLinkTexts = {
  title: string;
  intro: string;
  linkLabel: string;
  share: string;
  shareFailed: string;
  loading: string;
  error: string;
  retry: string;
  // What the client receives: {url} is the link. No product name (not decided by the team yet).
  message: string;
  opening: string;
  notFound: string;
  openFailed: string;
  back: string;
  // "3 clients sont venus par votre lien", by plural form ({n} is the number).
  referrals: Record<PluralForm, string>;
};

const fr: ShareLinkTexts = {
  title: 'Mon lien',
  intro:
    'Partagez ce lien avec vos clients : il ouvre votre page dans l’application, où ils peuvent vous réserver.',
  linkLabel: 'Votre lien',
  share: 'Partager mon lien',
  shareFailed: 'Impossible de partager pour le moment.',
  loading: 'Chargement de votre lien…',
  error: "Votre lien n'a pas pu être chargé.",
  retry: 'Réessayer',
  message: 'Réservez-moi directement dans l’application : {url}',
  opening: 'Ouverture de la page de l’artisan…',
  notFound: 'Ce lien ne mène à aucun artisan disponible.',
  openFailed: "La page de l'artisan n'a pas pu être ouverte.",
  back: 'Retour',
  referrals: {
    zero: 'Aucun client n’est encore venu par votre lien.',
    one: '1 client est venu par votre lien.',
    two: '{n} clients sont venus par votre lien.',
    few: '{n} clients sont venus par votre lien.',
    other: '{n} clients sont venus par votre lien.',
  },
};

const en: ShareLinkTexts = {
  title: 'My link',
  intro:
    'Share this link with your clients: it opens your page in the app, where they can book you.',
  linkLabel: 'Your link',
  share: 'Share my link',
  shareFailed: 'Could not share right now.',
  loading: 'Loading your link…',
  error: 'Your link could not be loaded.',
  retry: 'Try again',
  message: 'Book me directly in the app: {url}',
  opening: "Opening the provider's page…",
  notFound: 'This link does not lead to any available provider.',
  openFailed: "The provider's page could not be opened.",
  back: 'Back',
  referrals: {
    zero: 'No client has come through your link yet.',
    one: '1 client came through your link.',
    two: '{n} clients came through your link.',
    few: '{n} clients came through your link.',
    other: '{n} clients came through your link.',
  },
};

const ar: ShareLinkTexts = {
  title: 'رابطي',
  intro: 'شارك هذا الرابط مع حرفائك: يفتح صفحتك في التطبيق، حيث يمكنهم حجزك.',
  linkLabel: 'رابطك',
  share: 'مشاركة رابطي',
  shareFailed: 'تعذّرت المشاركة حاليًا.',
  loading: 'جارٍ تحميل رابطك…',
  error: 'تعذّر تحميل رابطك.',
  retry: 'أعد المحاولة',
  message: 'احجزني مباشرة في التطبيق: {url}',
  opening: 'جارٍ فتح صفحة الحرفي…',
  notFound: 'هذا الرابط لا يؤدي إلى أي حرفي متاح.',
  openFailed: 'تعذّر فتح صفحة الحرفي.',
  back: 'رجوع',
  referrals: {
    zero: 'لم يأتِ أي حريف عبر رابطك بعد.',
    one: 'جاء حريف واحد عبر رابطك.',
    two: 'جاء حريفان عبر رابطك.',
    few: 'جاء {n} حرفاء عبر رابطك.',
    other: 'جاء {n} حريفًا عبر رابطك.',
  },
};

export const shareLinkStrings: Record<AppLocale, ShareLinkTexts> = { fr, ar, en };

export function shareLinkTexts(locale: AppLocale = getAppLocale()): ShareLinkTexts {
  return shareLinkStrings[locale];
}

export function referralText(count: number, locale: AppLocale, texts: ShareLinkTexts): string {
  return texts.referrals[pluralForm(count, locale)].replace('{n}', String(count));
}

// What the share sheet gets (the same shape as the share button of the public page, share.ts).
export function shareLinkContent(url: string, texts: ShareLinkTexts) {
  return { message: texts.message.replace('{url}', url), title: texts.title };
}
