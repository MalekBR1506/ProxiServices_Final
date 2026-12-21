import { compactPhone, validatePhone } from '@/components/auth/validation';
import { liveTexts } from '@/i18n/live';
import { api, ApiError } from '@/lib/api';
import { DELEGATIONS, isDelegation } from '@/lib/delegations';
import { errorMessage } from '@/lib/error-messages';

import {
  coordinatesOf,
  isValidCoordinates,
  locationStrings,
  roundCoordinates,
  type Coordinates,
} from './location';
import { isProviderProfile, type ProfileCategory, type ProviderProfile } from './profile';

// The edit form of the provider profile: PUT /api/provider/profile (docs/api-contract.md, "Update the
// profile"). The values, the check before sending, the body (only what changed) and the texts of
// the errors, without React, so they are tested in __tests__/profile-edit.test.ts.
// The location (latitude and longitude) is chosen on the map screen (components/provider/location.ts)
// and comes back as one value: both are sent together, or none.

export const BIO_MAX = 500;
const PHONE_PREFIX = '+216';

export type EditValues = Readonly<{
  bio: string;
  // As typed, without the +216 (the field shows it as a prefix).
  phone: string;
  delegation: string | null;
  categoryIds: readonly string[];
  // The point of the map, or null while there is none.
  location: Coordinates | null;
}>;

export type EditField = 'bio' | 'phone' | 'delegation' | 'categoryIds' | 'location';
export type EditErrors = Partial<Record<EditField, string>>;

export type UpdateBody = Readonly<{
  bio?: string;
  phone?: string;
  delegation?: string;
  categoryIds?: string[];
  latitude?: number;
  longitude?: number;
}>;

// The keys of the texts in the dictionaries (src/i18n/*.json, group "provider"). The components read
// them with the `t` of useTranslation() (textsWith); the code here and the tests read editStrings,
// which looks up the current language each time.
export const editKeys = {
  title: 'provider.edit.title',
  back: 'buttons.back',
  editButton: 'provider.edit.title',
  bioLabel: 'provider.profile.bioTitle',
  bioPlaceholder: 'provider.edit.bioPlaceholder',
  phoneLabel: 'auth.phoneLabel',
  delegationLabel: 'provider.profile.delegationLabel',
  delegationPlaceholder: 'provider.edit.delegationPlaceholder',
  delegationSheetTitle: 'provider.edit.delegationSheetTitle',
  close: 'buttons.close',
  categoriesLabel: 'provider.profile.categoriesTitle',
  categoriesLoading: 'provider.edit.categoriesLoading',
  categoriesErrorTitle: 'provider.edit.categoriesErrorTitle',
  save: 'buttons.save',
  cancel: 'buttons.cancel',
  saved: 'provider.edit.saved',
  noChange: 'provider.edit.noChange',
  bioTooLong: ['provider.edit.bioTooLong', { max: BIO_MAX }],
  phoneRequired: 'provider.edit.phoneRequired',
  phoneInvalid: 'provider.edit.phoneInvalid',
  delegationRequired: 'provider.edit.delegationRequired',
  delegationInvalid: 'provider.edit.delegationInvalid',
  categoriesRequired: 'provider.edit.categoriesRequired',
  categoriesInvalid: 'provider.edit.categoriesInvalid',
  notFound: 'provider.profileNotFound',
  forbidden: 'provider.edit.forbidden',
} as const;

export const editStrings = liveTexts(editKeys);

export function bioCounter(bio: string): string {
  return `${bio.length} / ${BIO_MAX}`;
}

// The phone without the +216 for the field.
function phoneForField(phone: string): string {
  return phone.startsWith(PHONE_PREFIX) ? phone.slice(PHONE_PREFIX.length) : phone;
}

export function valuesFromProfile(profile: ProviderProfile): EditValues {
  return {
    bio: profile.bio,
    phone: phoneForField(profile.phone),
    delegation: isDelegation(profile.delegation) ? profile.delegation : null,
    categoryIds: profile.categories.map((category) => category.id),
    location: coordinatesOf(profile),
  };
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function sameLocation(a: Coordinates | null, b: Coordinates | null): boolean {
  if (a === null || b === null) return a === b;
  return a.latitude === b.latitude && a.longitude === b.longitude;
}

// Which fields differ from the loaded profile.
export function changedFields(initial: EditValues, current: EditValues): EditField[] {
  const changed: EditField[] = [];
  if (current.bio.trim() !== initial.bio.trim()) changed.push('bio');
  if (compactPhone(current.phone) !== compactPhone(initial.phone)) changed.push('phone');
  if (current.delegation !== initial.delegation) changed.push('delegation');
  if (!sameSet(current.categoryIds, initial.categoryIds)) changed.push('categoryIds');
  if (!sameLocation(initial.location, current.location)) changed.push('location');
  return changed;
}

// The check of the changed fields only: a field the provider did not touch is not sent, so an old
// value that does not pass the rules (a bio too long...) never blocks the save.
export function validateEdit(initial: EditValues, current: EditValues): EditErrors {
  const errors: EditErrors = {};
  for (const field of changedFields(initial, current)) {
    if (field === 'bio' && current.bio.trim().length > BIO_MAX) {
      errors.bio = editStrings.bioTooLong;
    }
    if (field === 'phone') {
      const problem = validatePhone(current.phone);
      if (problem === 'required') errors.phone = editStrings.phoneRequired;
      if (problem === 'invalid') errors.phone = editStrings.phoneInvalid;
    }
    if (field === 'delegation' && current.delegation === null) {
      errors.delegation = editStrings.delegationRequired;
    }
    if (field === 'categoryIds' && current.categoryIds.length === 0) {
      errors.categoryIds = editStrings.categoriesRequired;
    }
    if (field === 'location' && !isValidCoordinates(current.location)) {
      errors.location = locationStrings.invalid;
    }
  }
  return errors;
}

// The body of the PUT: only the fields that changed (a partial update).
export function buildUpdateBody(initial: EditValues, current: EditValues): UpdateBody {
  const body: {
    bio?: string;
    phone?: string;
    delegation?: string;
    categoryIds?: string[];
    latitude?: number;
    longitude?: number;
  } = {};
  for (const field of changedFields(initial, current)) {
    if (field === 'bio') body.bio = current.bio.trim();
    if (field === 'phone') body.phone = compactPhone(current.phone);
    if (field === 'delegation' && current.delegation !== null) {
      body.delegation = current.delegation;
    }
    if (field === 'categoryIds') body.categoryIds = [...current.categoryIds];
    if (field === 'location' && current.location !== null) {
      const point = roundCoordinates(current.location);
      body.latitude = point.latitude;
      body.longitude = point.longitude;
    }
  }
  return body;
}

export function hasBody(body: UpdateBody): boolean {
  return Object.keys(body).length > 0;
}

// The error fields of the API turned into our own texts (the messages of the API are English and
// for developers). `form` is the message for the whole form, shown above the button.
export function describeUpdateFailure(error: unknown): { fields: EditErrors; form: string | null } {
  if (!(error instanceof ApiError)) return { fields: {}, form: errorMessage(undefined) };
  if (error.code === 'NOT_FOUND') return { fields: {}, form: editStrings.notFound };
  if (error.code === 'FORBIDDEN') return { fields: {}, form: editStrings.forbidden };
  if (error.code !== 'VALIDATION_ERROR') return { fields: {}, form: errorMessage(error.code) };

  const fields: EditErrors = {};
  const received = error.fields ?? {};
  if (received.bio !== undefined) fields.bio = editStrings.bioTooLong;
  if (received.phone !== undefined) fields.phone = editStrings.phoneInvalid;
  if (received.delegation !== undefined) fields.delegation = editStrings.delegationInvalid;
  if (received.categoryIds !== undefined) fields.categoryIds = editStrings.categoriesInvalid;
  if (received.latitude !== undefined || received.longitude !== undefined) {
    fields.location = locationStrings.invalid;
  }
  const form = received.body !== undefined ? editStrings.noChange : null;
  if (Object.keys(fields).length === 0 && form === null) {
    return { fields, form: errorMessage(error.code) };
  }
  return { fields, form };
}

// PUT /api/provider/profile. Returns the updated profile. Throws an ApiError.
export async function updateProviderProfile(body: UpdateBody): Promise<ProviderProfile> {
  const answer = await api.put<{ profile?: unknown }>('/api/provider/profile', body);
  if (!isProviderProfile(answer?.profile)) {
    throw new ApiError({
      status: 200,
      code: 'INVALID_RESPONSE',
      message: 'Unexpected answer of the server',
    });
  }
  return answer.profile;
}

function isCategoryItem(value: unknown): value is ProfileCategory {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.slug === 'string' &&
    typeof item.nameFr === 'string' &&
    typeof item.nameAr === 'string' &&
    typeof item.nameEn === 'string' &&
    typeof item.icon === 'string'
  );
}

// GET /api/categories (public): the categories to choose from.
export async function fetchCategories(signal?: AbortSignal): Promise<ProfileCategory[]> {
  const answer = await api.get<{ items?: unknown }>('/api/categories', { signal });
  if (!Array.isArray(answer?.items) || !answer.items.every(isCategoryItem)) {
    throw new ApiError({
      status: 200,
      code: 'INVALID_RESPONSE',
      message: 'Unexpected answer of the server',
    });
  }
  return answer.items;
}

// The options of the delegation field: the name, with the governorate under it.
export const DELEGATION_OPTIONS = DELEGATIONS.map((delegation) => ({
  value: delegation.name,
  label: delegation.name,
  description: delegation.governorate,
}));
