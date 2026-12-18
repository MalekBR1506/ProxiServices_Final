import { useCallback, useState } from 'react';
import { Keyboard } from 'react-native';

import {
  buildUpdateBody,
  describeUpdateFailure,
  editStrings,
  hasBody,
  updateProviderProfile,
  validateEdit,
  valuesFromProfile,
  type EditErrors,
  type EditField,
  type EditValues,
} from './profile-edit';
import type { Coordinates } from './location';
import type { ProviderProfile } from './profile';

// The state of the edit form: the values, the errors (ours before sending, the ones of the API after),
// and the save. `onSaved` runs after a successful save.
export function useProfileEditForm(profile: ProviderProfile, onSaved: () => void) {
  // The values of the loaded profile: what "changed" is compared with.
  const [initial] = useState<EditValues>(() => valuesFromProfile(profile));
  const [values, setValues] = useState<EditValues>(initial);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<EditErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const localErrors = validateEdit(initial, values);
  // A field shows our error after a save attempt, and the error of the API until it is edited.
  const errors: EditErrors = submitted ? { ...serverErrors, ...localErrors } : serverErrors;

  const change = (field: EditField, next: Partial<EditValues>) => {
    setValues((current) => ({ ...current, ...next }));
    setServerErrors((current) => {
      const rest = { ...current };
      delete rest[field];
      return rest;
    });
    setFormError(null);
  };

  const setBio = (bio: string) => change('bio', { bio });
  const setPhone = (phone: string) => change('phone', { phone });
  const setDelegation = (delegation: string) => change('delegation', { delegation });
  // Stable (the form effect that takes the point of the map depends on it): it only uses state setters.
  const setLocation = useCallback((location: Coordinates) => {
    setValues((current) => ({ ...current, location }));
    setServerErrors((current) => {
      const rest = { ...current };
      delete rest.location;
      return rest;
    });
    setFormError(null);
  }, []);
  const toggleCategory = (id: string) => {
    const has = values.categoryIds.includes(id);
    const categoryIds = has
      ? values.categoryIds.filter((other) => other !== id)
      : [...values.categoryIds, id];
    change('categoryIds', { categoryIds });
  };

  const save = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setSubmitted(true);
    setFormError(null);
    if (Object.keys(localErrors).length > 0) return;
    const body = buildUpdateBody(initial, values);
    if (!hasBody(body)) {
      setFormError(editStrings.noChange);
      return;
    }
    setBusy(true);
    try {
      await updateProviderProfile(body);
      onSaved();
    } catch (error) {
      const failure = describeUpdateFailure(error);
      setServerErrors(failure.fields);
      setFormError(failure.form);
    } finally {
      setBusy(false);
    }
  };

  return {
    values,
    errors,
    formError,
    busy,
    setBio,
    setPhone,
    setDelegation,
    toggleCategory,
    setLocation,
    save,
  };
}
