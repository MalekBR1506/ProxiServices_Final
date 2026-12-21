import type { AppLanguage } from '@/i18n';

// The providers screen of an admin (docs/api-contract.md, "Admin", "Providers"): the types of
// GET /api/admin/providers and PATCH /api/admin/providers/{id}, and the pure helpers of the screen. No
// React here, so everything is tested in __tests__/admin-providers.test.ts. The texts are dictionary keys
// (src/i18n, group "admin.providers").

export type ProviderStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED';
export type ProviderAction = 'approve' | 'suspend';

export type AdminCategory = { slug: string; nameFr: string; nameAr: string; nameEn: string };

// An item of GET /api/admin/providers; `id` is the id of the provider profile.
export type AdminProvider = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  delegation: string;
  bio: string;
  categories: AdminCategory[];
  servicesCount: number;
  ratingAvg: number;
  ratingCount: number;
  status: ProviderStatus;
  registeredAt: string;
};

export type AdminProvidersPage = {
  items: AdminProvider[];
  page: number;
  limit: number;
  total: number;
};

// The segmented control, left to right: the providers to approve come first, it is the daily work.
export const PROVIDER_FILTERS: readonly ProviderStatus[] = ['PENDING', 'APPROVED', 'SUSPENDED'];

// Pages of 50 (the most the route gives): an admin list is short, so it is often one page.
export const PROVIDERS_PAGE_SIZE = 50;

export function providersPath(status: ProviderStatus, page: number): string {
  return `/api/admin/providers?status=${status}&page=${page}&limit=${PROVIDERS_PAGE_SIZE}`;
}

export function providerPath(id: string): string {
  return `/api/admin/providers/${encodeURIComponent(id)}`;
}

// What the admin can do from each status (the table of the contract).
export function actionsFor(status: ProviderStatus): ProviderAction[] {
  switch (status) {
    case 'PENDING':
      return ['approve', 'suspend'];
    case 'APPROVED':
      return ['suspend'];
    case 'SUSPENDED':
      return ['approve'];
  }
}

// The dictionary key of an action button. Approving a suspended provider reinstates it, and suspending
// a pending one rejects it, so the word follows the status.
export function actionKey(action: ProviderAction, status: ProviderStatus): string {
  if (action === 'approve') return status === 'SUSPENDED' ? 'reinstate' : 'approve';
  return status === 'PENDING' ? 'reject' : 'suspend';
}

// The dictionary key of the message shown when the change failed, from the code of the ApiError.
// EMAIL_NOT_VERIFIED is not sent by the server today (it has no e-mail check); it has its own clear
// message so it is ready if the check is added.
export function changeErrorKey(code: string): string {
  switch (code) {
    case 'EMAIL_NOT_VERIFIED':
      return 'admin.providers.errors.emailNotVerified';
    case 'INVALID_TRANSITION':
      return 'admin.providers.errors.invalidTransition';
    case 'NOT_FOUND':
      return 'admin.providers.errors.notFound';
    case 'FORBIDDEN':
      return 'admin.providers.errors.forbidden';
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return 'errors.network';
    default:
      return 'errors.generic';
  }
}

// After a failed change, the list is read again when the provider changed or disappeared meanwhile.
export function reloadAfterError(code: string): boolean {
  return code === 'INVALID_TRANSITION' || code === 'NOT_FOUND';
}

// The name of a category in the language of the app.
export function categoryName(category: AdminCategory, language: AppLanguage): string {
  if (language === 'ar') return category.nameAr;
  if (language === 'en') return category.nameEn;
  return category.nameFr;
}

// The rows of the list after a change of status: a provider whose status left the filter goes away at
// once; one that stays is replaced by the answer of the server.
export function afterStatusChange(
  items: readonly AdminProvider[],
  changed: AdminProvider,
  filter: ProviderStatus,
): AdminProvider[] {
  if (changed.status !== filter) return items.filter((item) => item.id !== changed.id);
  return items.map((item) => (item.id === changed.id ? changed : item));
}

// The next page of a filter, without a provider twice (a new account may shift the pages).
export function appendProviders(
  shown: readonly AdminProvider[],
  next: readonly AdminProvider[],
): AdminProvider[] {
  const ids = new Set(shown.map((item) => item.id));
  return [...shown, ...next.filter((item) => !ids.has(item.id))];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isAdminProvider(value: unknown): value is AdminProvider {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.email === 'string' &&
    (value.phone === null || typeof value.phone === 'string') &&
    typeof value.delegation === 'string' &&
    Array.isArray(value.categories) &&
    typeof value.servicesCount === 'number' &&
    (value.status === 'PENDING' || value.status === 'APPROVED' || value.status === 'SUSPENDED') &&
    typeof value.registeredAt === 'string'
  );
}

export function isAdminProvidersPage(value: unknown): value is AdminProvidersPage {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isAdminProvider) &&
    typeof value.page === 'number' &&
    typeof value.total === 'number'
  );
}
