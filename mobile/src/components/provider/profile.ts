import { liveTexts } from '@/i18n/live';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';
import { getAppLocale, type AppLocale } from '@/lib/locale';

// The profile of the logged-in provider: GET /api/provider/profile (docs/api-contract.md, "Provider
// profile"). Types, the check of the answer and the texts of the error, without React, so they
// are tested in __tests__/provider-profile.test.ts.

export type ProfileCategory = Readonly<{
  id: string;
  slug: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  icon: string;
}>;

export type ProviderProfile = Readonly<{
  // The id of the provider PROFILE (not of the user).
  id: string;
  name: string;
  email: string;
  phone: string;
  delegation: string;
  // Can be an empty text.
  bio: string;
  latitude: number | null;
  longitude: number | null;
  ratingAvg: number;
  ratingCount: number;
  status: 'PENDING' | 'APPROVED' | 'SUSPENDED';
  categories: readonly ProfileCategory[];
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCategory(value: unknown): value is ProfileCategory {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.slug === 'string' &&
    typeof value.nameFr === 'string' &&
    typeof value.nameAr === 'string' &&
    typeof value.nameEn === 'string' &&
    typeof value.icon === 'string'
  );
}

// Is this the profile object of the contract? (The server is ours, but a wrong answer must show an
// error, not crash the screen.) Only what the screen reads is checked strictly.
export function isProviderProfile(value: unknown): value is ProviderProfile {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.email === 'string' &&
    typeof value.delegation === 'string' &&
    typeof value.bio === 'string' &&
    Array.isArray(value.categories) &&
    value.categories.every(isCategory)
  );
}

// GET /api/provider/profile. Throws an ApiError: the one of the API, or INVALID_RESPONSE when the
// answer does not have the shape of the contract.
export async function fetchProviderProfile(signal?: AbortSignal): Promise<ProviderProfile> {
  const answer = await api.get<{ profile?: unknown }>('/api/provider/profile', { signal });
  if (!isProviderProfile(answer?.profile)) {
    throw new ApiError({
      status: 200,
      code: 'INVALID_RESPONSE',
      message: 'Unexpected answer of the server',
    });
  }
  return answer.profile;
}

// The keys of the texts in the dictionaries (src/i18n/*.json, group "provider"). The components read
// them with the `t` of useTranslation() (textsWith); the code here and the tests read profileStrings,
// which looks up the current language each time.
export const profileKeys = {
  loading: 'provider.profile.loading',
  errorTitle: 'provider.profile.errorTitle',
  notFound: 'provider.profileNotFound',
  bioTitle: 'provider.profile.bioTitle',
  emptyBio: 'provider.profile.emptyBio',
  categoriesTitle: 'provider.profile.categoriesTitle',
  noCategories: 'provider.profile.noCategories',
  delegationLabel: 'provider.profile.delegationLabel',
} as const;

export const profileStrings = liveTexts(profileKeys);

// Our own text from the error: the message of the API is English and for developers.
export function profileErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return errorMessage(undefined);
  return error.code === 'NOT_FOUND' ? profileStrings.notFound : errorMessage(error.code);
}

// The bio to show, or null when there is none (an empty bio, or only spaces).
export function bioText(profile: Pick<ProviderProfile, 'bio'>): string | null {
  const bio = profile.bio.trim();
  return bio === '' ? null : bio;
}

// The name of a category in the language of the app (a component passes the language of useAppLocale(),
// so it shows the new name after a change).
export function categoryLabel(
  category: Pick<ProfileCategory, 'nameFr' | 'nameAr' | 'nameEn'>,
  locale: AppLocale = getAppLocale(),
): string {
  if (locale === 'ar') return category.nameAr;
  if (locale === 'en') return category.nameEn;
  return category.nameFr;
}
