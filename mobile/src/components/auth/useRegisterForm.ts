import { useRef, useState, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';

import { useToast } from '@/components/ui';

import { authErrors, authStrings } from './strings';
import {
  passwordStrength,
  validateRegister,
  type RegisterErrors,
  type RegisterValues,
  type Role,
} from './validation';

type Field = keyof RegisterValues;
type InputRef = ComponentRef<typeof TextInput>;

const FIELDS: readonly Field[] = ['name', 'email', 'phone', 'password'];
const NO_TOUCH: Record<Field, boolean> = {
  name: false,
  email: false,
  phone: false,
  password: false,
};

// State of the register screen: the values, the role, the error under each field and the keyboard
// order (Next moves to the following field, Done on the last one sends the form).
// An error shows once the field has been left, or once the user tried to send the form.
export function useRegisterForm() {
  const toast = useToast();
  const [values, setValues] = useState<RegisterValues>({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [role, setRole] = useState<Role>('CLIENT');
  const [touched, setTouched] = useState(NO_TOUCH);
  const [submitted, setSubmitted] = useState(false);

  const refs = {
    name: useRef<InputRef>(null),
    email: useRef<InputRef>(null),
    phone: useRef<InputRef>(null),
    password: useRef<InputRef>(null),
  };

  const codes: RegisterErrors = validateRegister(values);

  const errorText = (field: Field): string | undefined => {
    if (!touched[field] && !submitted) return undefined;
    // Each error table is indexed by its own set of codes; the code comes from the same field.
    switch (field) {
      case 'name':
        return codes.name ? authErrors.name[codes.name] : undefined;
      case 'email':
        return codes.email ? authErrors.email[codes.email] : undefined;
      case 'phone':
        return codes.phone ? authErrors.phone[codes.phone] : undefined;
      case 'password':
        return codes.password ? authErrors.password[codes.password] : undefined;
    }
  };

  const submit = () => {
    setSubmitted(true);
    const firstInvalid = FIELDS.find((field) => codes[field] !== null);
    if (firstInvalid) {
      refs[firstInvalid].current?.focus();
      return;
    }
    // Placeholder until the register request is connected (step 2 of the task).
    toast.show(authStrings.registerSoon, 'info');
  };

  // Props shared by the four inputs of the form.
  const fieldProps = (field: Field, next?: Field) => ({
    value: values[field],
    onChangeText: (text: string) => setValues((current) => ({ ...current, [field]: text })),
    onBlur: () => setTouched((current) => ({ ...current, [field]: true })),
    error: errorText(field),
    ref: refs[field],
    returnKeyType: next ? ('next' as const) : ('done' as const),
    submitBehavior: next ? ('submit' as const) : ('blurAndSubmit' as const),
    onSubmitEditing: next ? () => refs[next].current?.focus() : submit,
  });

  const password = values.password;
  const strength = password.length > 0 ? passwordStrength(password) : undefined;
  const strengthLabel = strength ? authStrings.strength[strength as 1 | 2 | 3 | 4] : undefined;

  return { role, setRole, fieldProps, submit, strength, strengthLabel };
}
