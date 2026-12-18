import { useState } from 'react';
import { Keyboard } from 'react-native';

import {
  buildServiceBody,
  createService,
  describeServiceFailure,
  EMPTY_VALUES,
  updateService,
  validateService,
  valuesFromService,
  type ProviderService,
  type ServiceErrors,
  type ServiceField,
  type ServiceValues,
} from './services';

// The state of the add / edit form of a service. `service` is the service to edit, or null for a new
// one. `onSaved` gets the service the server answered.
export function useServiceForm(
  service: ProviderService | null,
  onSaved: (saved: ProviderService, created: boolean) => void,
) {
  const [values, setValues] = useState<ServiceValues>(() =>
    service ? valuesFromService(service) : EMPTY_VALUES,
  );
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<ServiceErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const localErrors = validateService(values);
  // A field shows our error after a save attempt, and the error of the API until it is edited.
  const errors: ServiceErrors = submitted ? { ...serverErrors, ...localErrors } : serverErrors;

  const set = (field: ServiceField, value: string | null) => {
    setValues((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => {
      const rest = { ...current };
      delete rest[field];
      return rest;
    });
    setFormError(null);
  };

  const save = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setSubmitted(true);
    setFormError(null);
    if (Object.keys(localErrors).length > 0) return;
    const body = buildServiceBody(values);
    setBusy(true);
    try {
      const saved = service ? await updateService(service.id, body) : await createService(body);
      onSaved(saved, service === null);
    } catch (error) {
      const failure = describeServiceFailure(error);
      setServerErrors(failure.fields);
      setFormError(failure.form);
    } finally {
      setBusy(false);
    }
  };

  return { values, errors, formError, busy, set, save };
}
