import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';

// The services of the logged-in provider: /api/provider/services (docs/api-contract.md, "Provider
// services"). Types, the check of the form, the body, the price texts and the French texts of the
// errors, without React, so they are tested in __tests__/provider-services.test.ts.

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

export const serviceStrings = {
  title: 'Mes services',
  loading: 'Chargement de vos services',
  errorTitle: 'Services indisponibles',
  add: 'Ajouter un service',
  addTitle: 'Nouveau service',
  editTitle: 'Modifier le service',
  edit: 'Modifier',
  remove: 'Supprimer',
  close: 'Fermer',
  titleLabel: 'Titre',
  titlePlaceholder: 'Réparation de fuite',
  descriptionLabel: 'Description',
  descriptionPlaceholder: 'Ce que comprend ce service (facultatif).',
  categoryLabel: 'Métier',
  categoryPlaceholder: 'Choisir un métier',
  categorySheetTitle: 'Choisir un métier',
  priceMinLabel: 'Prix minimum',
  priceMaxLabel: 'Prix maximum',
  priceHint: 'En dinars (DT), facultatif.',
  durationLabel: 'Durée (minutes)',
  save: 'Enregistrer',
  cancel: 'Annuler',
  added: 'Service ajouté.',
  updated: 'Service modifié.',
  deleted: 'Service supprimé.',
  confirmTitle: 'Supprimer ce service ?',
  confirmMessage: (title: string) =>
    `« ${title} » sera supprimé. Les réservations déjà faites sont conservées.`,
  confirmDelete: 'Supprimer',
  confirmCancel: 'Annuler',
  titleLength: `Le titre doit avoir entre ${TITLE_MIN} et ${TITLE_MAX} caractères.`,
  descriptionTooLong: `La description ne peut pas dépasser ${DESCRIPTION_MAX} caractères.`,
  categoryRequired: 'Choisissez un métier.',
  categoryUnknown: "Ce métier n'existe plus. Fermez et rouvrez le formulaire.",
  priceInvalid: 'Saisissez un prix en dinars, avec 3 décimales au plus (par exemple 40 ou 40,5).',
  pricePositive: 'Le prix doit être supérieur à 0.',
  priceTooHigh: 'Ce prix est trop élevé.',
  priceMaxBelowMin: 'Le prix maximum doit être au moins égal au prix minimum.',
  durationInvalid: 'Saisissez un nombre entier de minutes, supérieur à 0.',
  notFound: "Ce service n'existe plus. La liste va se recharger.",
  forbidden: 'Seul un artisan peut gérer ses services.',
  profileNotFound: 'Votre profil artisan est introuvable. Contactez le support.',
  noPrice: 'Prix sur demande',
  categoriesUnavailable: 'Les métiers ne sont pas disponibles. Réessayez.',
} as const;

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

const PRICE_TEXT: Record<PriceProblem, string> = {
  invalid: serviceStrings.priceInvalid,
  positive: serviceStrings.pricePositive,
  tooHigh: serviceStrings.priceTooHigh,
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
  if (min !== null && 'problem' in min) errors.priceMin = PRICE_TEXT[min.problem];
  if (max !== null && 'problem' in max) errors.priceMax = PRICE_TEXT[max.problem];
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

// 40 -> "40", 40.5 -> "40,5", 40.25 -> "40,25": French decimal comma, no useless zeros.
function dinars(value: number): string {
  return String(value).replace('.', ',');
}

// The price range of a service: "40 – 80 DT", "À partir de 40 DT", "Jusqu'à 80 DT", "60 DT" (same
// price twice), or "Prix sur demande" when there is none.
export function priceRangeText(service: Pick<ProviderService, 'priceMin' | 'priceMax'>): string {
  const { priceMin: min, priceMax: max } = service;
  if (min === null && max === null) return serviceStrings.noPrice;
  if (min !== null && max !== null) {
    return min === max ? `${dinars(min)} DT` : `${dinars(min)} – ${dinars(max)} DT`;
  }
  return min !== null ? `À partir de ${dinars(min)} DT` : `Jusqu'à ${dinars(max ?? 0)} DT`;
}

export function durationText(service: Pick<ProviderService, 'durationMin'>): string | null {
  const minutes = service.durationMin;
  if (minutes === null) return null;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`;
}

// ---------- the errors ----------

// Our French text for a failed list load.
export function listErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return errorMessage(undefined);
  if (error.code === 'NOT_FOUND') return serviceStrings.profileNotFound;
  if (error.code === 'FORBIDDEN') return serviceStrings.forbidden;
  return errorMessage(error.code);
}

// The fields of a 400 of the API turned into our French texts (its messages are English). `form` is a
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
