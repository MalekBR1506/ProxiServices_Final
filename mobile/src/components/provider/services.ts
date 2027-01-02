import i18n, { type AppLanguage } from '@/i18n';
import { liveTexts } from '@/i18n/live';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';
import { currentLanguage, formatPrice, formatPriceRange } from '@/lib/format';

// The services of the logged-in provider: /api/provider/services (docs/api-contract.md, "Provider
// services"). Types, the check of the form, the body, the price texts and the texts of the errors, without React, so they are tested in __tests__/provider-services.test.ts.

export type ProviderService = Readonly<{
  id: string;
  categoryId: string;
  title: string;
  // "" when there is none.
  description: string;
  // In DT. null when the provider gave none. (This route answers numbers, not "40.000" texts.)
  priceMin: number | null;
  priceMax: number | null;
  // In minutes, or null.
  durationMin: number | null;
}>;

export const TITLE_MIN = 3;
export const TITLE_MAX = 80;
export const DESCRIPTION_MAX = 500;
export const PRICE_MAX = 9_999_999.999;
export const DURATION_MAX = 2_147_483_647;

// The keys of the texts in the dictionaries (src/i18n/*.json, group "provider.services"). The
// components read them with the `t` of useTranslation() (textsWith); the code here and the tests read
// serviceStrings, which looks up the current language each time.
export const serviceKeys = {
  title: 'provider.services.title',
  loading: 'provider.services.loading',
  errorTitle: 'provider.services.errorTitle',
  add: 'provider.services.add',
  addTitle: 'provider.services.addTitle',
  editTitle: 'provider.services.editTitle',
  edit: 'buttons.edit',
  remove: 'buttons.delete',
  close: 'buttons.close',
  titleLabel: 'provider.services.titleLabel',
  titlePlaceholder: 'provider.services.titlePlaceholder',
  descriptionLabel: 'provider.services.descriptionLabel',
  descriptionPlaceholder: 'provider.services.descriptionPlaceholder',
  categoryLabel: 'provider.services.categoryLabel',
  categoryPlaceholder: 'provider.services.categoryPlaceholder',
  categorySheetTitle: 'provider.services.categoryPlaceholder',
  priceMinLabel: 'provider.services.priceMinLabel',
  priceMaxLabel: 'provider.services.priceMaxLabel',
  priceHint: 'provider.services.priceHint',
  durationLabel: 'provider.services.durationLabel',
  save: 'buttons.save',
  cancel: 'buttons.cancel',
  added: 'provider.services.added',
  updated: 'provider.services.updated',
  deleted: 'provider.services.deleted',
  confirmTitle: 'provider.services.confirmTitle',
  confirmDelete: 'buttons.delete',
  confirmCancel: 'buttons.cancel',
  titleLength: ['provider.services.titleLength', { min: TITLE_MIN, max: TITLE_MAX }],
  descriptionTooLong: ['provider.services.descriptionTooLong', { max: DESCRIPTION_MAX }],
  categoryRequired: 'provider.services.categoryRequired',
  categoryUnknown: 'provider.services.categoryUnknown',
  priceInvalid: 'provider.services.priceInvalid',
  pricePositive: 'provider.services.pricePositive',
  priceTooHigh: 'provider.services.priceTooHigh',
  priceMaxBelowMin: 'provider.services.priceMaxBelowMin',
  durationInvalid: 'provider.services.durationInvalid',
  notFound: 'provider.services.notFound',
  forbidden: 'provider.services.forbidden',
  profileNotFound: 'provider.profileNotFound',
  noPrice: 'provider.services.noPrice',
  categoriesUnavailable: 'provider.services.categoriesUnavailable',
} as const;

export const serviceStrings = liveTexts(serviceKeys);

// The text of the confirmation before a service is deleted (the title is the one of the provider).
export function confirmDeleteMessage(
  title: string,
  language: AppLanguage = currentLanguage(),
): string {
  return i18n.getFixedT(language)('provider.services.confirmMessage', { title });
}

// ---------- the answers of the API ----------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNumberOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

export function isProviderService(value: unknown): value is ProviderService {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.categoryId === 'string' &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    isNumberOrNull(value.priceMin) &&
    isNumberOrNull(value.priceMax) &&
    isNumberOrNull(value.durationMin)
  );
}

function invalidResponse(): ApiError {
  return new ApiError({
    status: 200,
    code: 'INVALID_RESPONSE',
    message: 'Unexpected answer of the server',
  });
}

function oneService(answer: { service?: unknown } | undefined): ProviderService {
  if (!isProviderService(answer?.service)) throw invalidResponse();
  return answer.service;
}

export async function fetchServices(signal?: AbortSignal): Promise<ProviderService[]> {
  const answer = await api.get<{ services?: unknown }>('/api/provider/services', { signal });
  if (!Array.isArray(answer?.services) || !answer.services.every(isProviderService)) {
    throw invalidResponse();
  }
  return answer.services;
}

export async function createService(body: ServiceBody): Promise<ProviderService> {
  return oneService(await api.post<{ service?: unknown }>('/api/provider/services', body));
}

export async function updateService(id: string, body: ServiceBody): Promise<ProviderService> {
  return oneService(
    await api.put<{ service?: unknown }>(`/api/provider/services/${encodeURIComponent(id)}`, body),
  );
}

export async function deleteService(id: string): Promise<void> {
  await api(`/api/provider/services/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ---------- the form ----------

// What the fields hold: texts, as typed.
export type ServiceValues = Readonly<{
  categoryId: string | null;
  title: string;
  description: string;
  priceMin: string;
  priceMax: string;
  duration: string;
}>;

export type ServiceField = keyof ServiceValues;
export type ServiceErrors = Partial<Record<ServiceField, string>>;

// The body of the POST and of the PUT (the same: a PUT replaces the service, so a field that is left
// empty is not sent and becomes empty on the server).
export type ServiceBody = Readonly<{
  categoryId: string;
  title: string;
  description?: string;
  priceMin?: number;
  priceMax?: number;
  durationMin?: number;
}>;

export const EMPTY_VALUES: ServiceValues = {
  categoryId: null,
  title: '',
  description: '',
  priceMin: '',
  priceMax: '',
  duration: '',
};

// A number as the field shows it: no ".0", a comma like in French.
export function numberText(value: number | null): string {
  return value === null ? '' : String(value).replace('.', ',');
}

export function valuesFromService(service: ProviderService): ServiceValues {
  return {
    categoryId: service.categoryId,
    title: service.title,
    description: service.description,
    priceMin: numberText(service.priceMin),
    priceMax: numberText(service.priceMax),
    duration: numberText(service.durationMin),
  };
}

export type PriceProblem = 'invalid' | 'positive' | 'tooHigh';

// A price as typed ("40", "40,5", "40.250"), or the problem. Empty is not a problem here: the caller
// decides (the price is optional).
export function parsePrice(text: string): { value: number } | { problem: PriceProblem } {
  const compact = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,3})?$/.test(compact)) return { problem: 'invalid' };
  const value = Number(compact);
  if (value <= 0) return { problem: 'positive' };
  if (value > PRICE_MAX) return { problem: 'tooHigh' };
  return { value };
}

function parseDuration(text: string): number | null {
  const compact = text.trim();
  if (!/^\d+$/.test(compact)) return null;
  const value = Number(compact);
  return value > 0 && value <= DURATION_MAX ? value : null;
}

const PRICE_KEY: Record<PriceProblem, 'priceInvalid' | 'pricePositive' | 'priceTooHigh'> = {
  invalid: 'priceInvalid',
  positive: 'pricePositive',
  tooHigh: 'priceTooHigh',
};

export function validateService(values: ServiceValues): ServiceErrors {
  const errors: ServiceErrors = {};
  if (values.categoryId === null) errors.categoryId = serviceStrings.categoryRequired;

  const title = values.title.trim();
  if (title.length < TITLE_MIN || title.length > TITLE_MAX)
    errors.title = serviceStrings.titleLength;
  if (values.description.trim().length > DESCRIPTION_MAX) {
    errors.description = serviceStrings.descriptionTooLong;
  }

  const min = values.priceMin.trim() === '' ? null : parsePrice(values.priceMin);
  const max = values.priceMax.trim() === '' ? null : parsePrice(values.priceMax);
  if (min !== null && 'problem' in min) errors.priceMin = serviceStrings[PRICE_KEY[min.problem]];
  if (max !== null && 'problem' in max) errors.priceMax = serviceStrings[PRICE_KEY[max.problem]];
  if (min !== null && max !== null && 'value' in min && 'value' in max && min.value > max.value) {
    errors.priceMax = serviceStrings.priceMaxBelowMin;
  }

  if (values.duration.trim() !== '' && parseDuration(values.duration) === null) {
    errors.duration = serviceStrings.durationInvalid;
  }
  return errors;
}

// The body of the request. Call it only when validateService found nothing.
export function buildServiceBody(values: ServiceValues): ServiceBody {
  const body: {
    categoryId: string;
    title: string;
    description?: string;
    priceMin?: number;
    priceMax?: number;
    durationMin?: number;
  } = { categoryId: values.categoryId ?? '', title: values.title.trim() };
  const description = values.description.trim();
  if (description !== '') body.description = description;
  const min = values.priceMin.trim() === '' ? null : parsePrice(values.priceMin);
  const max = values.priceMax.trim() === '' ? null : parsePrice(values.priceMax);
  if (min !== null && 'value' in min) body.priceMin = min.value;
  if (max !== null && 'value' in max) body.priceMax = max.value;
  const duration = values.duration.trim() === '' ? null : parseDuration(values.duration);
  if (duration !== null) body.durationMin = duration;
  return body;
}

// ---------- the texts of the list ----------

// The price range of a service in the language asked (a component passes the language of
// useAppLocale(), so it changes with the picker): "40 – 80 DT", "À partir de 40 DT", "Jusqu'à 80 DT",
// "60 DT" (same price twice), or "Prix sur demande" when there is none. Numbers and the unit come from
// lib/format.ts ("80,5 DT" in French, "80.5 DT" in English, "80,5 د.ت" in Arabic).
export function priceRangeText(
  service: Pick<ProviderService, 'priceMin' | 'priceMax'>,
  language: AppLanguage = currentLanguage(),
): string {
  const t = i18n.getFixedT(language);
  const { priceMin: min, priceMax: max } = service;
  if (min === null && max === null) return t(serviceKeys.noPrice);
  if (min !== null && max !== null) return formatPriceRange(min, max, language);
  return min !== null
    ? t('provider.services.priceFrom', { price: formatPrice(min, language) })
    : t('provider.services.priceUpTo', { price: formatPrice(max, language) });
}

// "45 min", "2 h", "1 h 30" (and the same with the Arabic units), or null when there is none.
export function durationText(
  service: Pick<ProviderService, 'durationMin'>,
  language: AppLanguage = currentLanguage(),
): string | null {
  const minutes = service.durationMin;
  if (minutes === null) return null;
  const t = i18n.getFixedT(language);
  if (minutes < 60) return t('provider.services.durationMinutes', { minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0
    ? t('provider.services.durationHours', { hours })
    : t('provider.services.durationHoursMinutes', {
        hours,
        minutes: String(rest).padStart(2, '0'),
      });
}

// ---------- the errors ----------

// Our text for a failed list load.
export function listErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return errorMessage(undefined);
  if (error.code === 'NOT_FOUND') return serviceStrings.profileNotFound;
  if (error.code === 'FORBIDDEN') return serviceStrings.forbidden;
  return errorMessage(error.code);
}

// The fields of a 400 of the API turned into our own texts (its messages are English). `form` is a
// message for the whole form, shown above the button.
export function describeServiceFailure(error: unknown): {
  fields: ServiceErrors;
  form: string | null;
} {
  if (!(error instanceof ApiError)) return { fields: {}, form: errorMessage(undefined) };
  if (error.code === 'NOT_FOUND') return { fields: {}, form: serviceStrings.notFound };
  if (error.code === 'FORBIDDEN') return { fields: {}, form: serviceStrings.forbidden };
  if (error.code !== 'VALIDATION_ERROR') return { fields: {}, form: errorMessage(error.code) };

  const received = error.fields ?? {};
  const fields: ServiceErrors = {};
  if (received.categoryId !== undefined) fields.categoryId = serviceStrings.categoryUnknown;
  if (received.title !== undefined) fields.title = serviceStrings.titleLength;
  if (received.description !== undefined) fields.description = serviceStrings.descriptionTooLong;
  if (received.priceMin !== undefined) fields.priceMin = serviceStrings.priceInvalid;
  if (received.priceMax !== undefined) {
    fields.priceMax = received.priceMax.includes('priceMin')
      ? serviceStrings.priceMaxBelowMin
      : serviceStrings.priceInvalid;
  }
  if (received.durationMin !== undefined) fields.duration = serviceStrings.durationInvalid;
  if (Object.keys(fields).length === 0) return { fields, form: errorMessage(error.code) };
  return { fields, form: null };
}

// The message of a failed delete.
export function deleteErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'NOT_FOUND') return serviceStrings.notFound;
  return error instanceof ApiError ? errorMessage(error.code) : errorMessage(undefined);
}
