import { compactPhone, validatePhone } from '@/components/auth/validation';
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
import type { ServiceArea } from './service-area';

// The edit form of the provider profile: PUT /api/provider/profile (docs/api-contract.md, "Update the
// profile"). The values, the check before sending, the body (only what changed) and the French texts
// of the errors, without React, so they are tested in __tests__/profile-edit.test.ts.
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
  // The zone the provider works in (R15), or null to remove it (the "Zone d'intervention" screen).
  serviceArea?: ServiceArea | null;
}>;

export const editStrings = {
  title: 'Modifier mon profil',
  back: 'Retour',
  editButton: 'Modifier mon profil',
  bioLabel: 'Présentation',
  bioPlaceholder: 'Parlez de votre expérience et de vos méthodes.',
  phoneLabel: 'Téléphone',
  delegationLabel: "Zone d'intervention",
  delegationPlaceholder: 'Choisir une zone',
  delegationSheetTitle: "Choisir votre zone d'intervention",
  close: 'Fermer',
  categoriesLabel: 'Métiers',
  categoriesLoading: 'Chargement des métiers',
  categoriesErrorTitle: 'Métiers indisponibles',
  save: 'Enregistrer',
  cancel: 'Annuler',
  saved: 'Profil mis à jour.',
  noChange: 'Aucune modification à enregistrer.',
  bioTooLong: `La présentation ne peut pas dépasser ${BIO_MAX} caractères.`,
  phoneRequired: 'Saisissez votre numéro de téléphone.',
  phoneInvalid: 'Numéro invalide : 8 chiffres, qui commencent par 2 à 9.',
  delegationRequired: 'Choisissez votre zone d’intervention.',
  delegationInvalid: 'Cette zone n’est pas dans la liste.',
  categoriesRequired: 'Choisissez au moins un métier.',
  categoriesInvalid: 'Un des métiers choisis n’existe plus. Rechargez la liste.',
  notFound: 'Votre profil artisan est introuvable. Contactez le support.',
  forbidden: 'Seul un artisan peut modifier ce profil.',
} as const;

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

// The error fields of the API turned into our French texts (the messages of the API are English and
// for developers). `form` is the message for the whole form, shown above the button.
export function describeUpdateFailure(error: unknown): { fields: EditErrors; form: string | null } {
  if (!(error instanceof ApiError)) return { fields: {}, form: errorMessage(undefined) };
  if (error.code === 'NOT_FOUND') return { fields: {}, form: editStrings.notFound };
  if (error.code === 'FORBIDDEN') return { fields: {}, form: editStrings.forbidden };
  // The chosen point is outside Tunisia: shown under the location field.
  if (error.code === 'OUTSIDE_TUNISIA') {
    return { fields: { location: errorMessage(error.code) }, form: null };
  }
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
