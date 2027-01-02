import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Keyboard, type TextInput } from 'react-native';

import { useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';

import { closeRegister } from './close-register';
import { markCodeSent } from './code-timer';
import { passwordsMatch, shownConfirmError } from './password-reset';
import { describeFailure, registerRequest, type AuthField } from './requests';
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
// An error shows once the field has been left, or once the user tried to send the form. After a good
// answer, signIn stores the session and the root layout opens the tabs of the role. A failure of the
// whole form (no network, an unknown error) is shown by the screen as one message above the button
// (formError); a refused field is shown under its field. Only the success message is a toast.
export function useRegisterForm() {
  const toast = useToast();
  const router = useRouter();
  const { signIn } = useAuth();
  const [busy, setBusy] = useState(false);
  // What the server refused, under the field; it goes away when the user edits that field.
  const [serverError, setServerError] = useState<Partial<Record<AuthField, string>>>({});
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [values, setValues] = useState<RegisterValues>({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [role, setRole] = useState<Role>('CLIENT');
  const [touched, setTouched] = useState(NO_TOUCH);
  const [submitted, setSubmitted] = useState(false);
  // The second typing of the password: the error shows once the field has been left.
  const [confirmation, setConfirmation] = useState('');
  const [confirmationLeft, setConfirmationLeft] = useState(false);

  // One useRef per line, at the top level of the hook: the React Compiler caches an object and the
  // hooks inside it would be skipped on the next render ("Rendered fewer hooks than expected").
  const nameRef = useRef<InputRef>(null);
  const emailRef = useRef<InputRef>(null);
  const phoneRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);
  const confirmationRef = useRef<InputRef>(null);
  const refs = {
    name: nameRef,
    email: emailRef,
    phone: phoneRef,
    password: passwordRef,
    confirmation: confirmationRef,
  };

  const codes: RegisterErrors = validateRegister(values);
  const sameTyping = passwordsMatch(values.password, confirmation);

  const errorText = (field: Field): string | undefined => {
    if (!touched[field] && !submitted) return serverError[field];
    // Each error table is indexed by its own set of codes; the code comes from the same field.
    return localErrorText(field) ?? serverError[field];
  };

  const localErrorText = (field: Field): string | undefined => {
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

  const submit = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setSubmitted(true);
    setServerError({});
    setFormError(undefined);
    const firstInvalid = FIELDS.find((field) => codes[field] !== null);
    if (firstInvalid) {
      refs[firstInvalid].current?.focus();
      return;
    }
    if (!sameTyping) {
      setConfirmationLeft(true);
      confirmationRef.current?.focus();
      return;
    }

    setBusy(true);
    try {
      const answer = await registerRequest(values, role);
      markCodeSent(answer.user.email);
      await closeRegister(router);
      await signIn(answer.token, answer.user);
      haptic('success');
      toast.show(authStrings.registerWelcome, 'success');
    } catch (error) {
      haptic('error');
      const failure = describeFailure(error, 'register');
      setServerError(failure.fields);
      const firstServer = FIELDS.find((field) => failure.fields[field]);
      if (firstServer) refs[firstServer].current?.focus();
      setFormError(failure.general);
      setBusy(false);
    }
  };

  // Props shared by the four inputs of the form.
  const fieldProps = (field: Field, next?: Field | 'confirmation') => ({
    value: values[field],
    onChangeText: (text: string) => {
      setValues((current) => ({ ...current, [field]: text }));
      setServerError((current) => ({ ...current, [field]: undefined }));
      setFormError(undefined);
    },
    onBlur: () => setTouched((current) => ({ ...current, [field]: true })),
    error: errorText(field),
    ref: refs[field],
    returnKeyType: next ? ('next' as const) : ('done' as const),
    submitBehavior: next ? ('submit' as const) : ('blurAndSubmit' as const),
    onSubmitEditing: next ? () => refs[next].current?.focus() : submit,
  });

  // Props of the "confirm the password" input, under the password.
  const confirmationProps = {
    value: confirmation,
    onChangeText: (text: string) => {
      setConfirmation(text);
      setFormError(undefined);
    },
    onBlur: () => setConfirmationLeft(true),
    error: shownConfirmError(values.password, confirmation, confirmationLeft || submitted),
    ref: confirmationRef,
    returnKeyType: 'done' as const,
    submitBehavior: 'blurAndSubmit' as const,
    onSubmitEditing: submit,
  };

  const password = values.password;
  const strength = password.length > 0 ? passwordStrength(password) : undefined;
  const strengthLabel = strength ? authStrings.strength[strength as 1 | 2 | 3 | 4] : undefined;

  return {
    role,
    setRole,
    fieldProps,
    confirmationProps,
    // The button waits until the two typings of the password are the same.
    canSubmit: sameTyping,
    submit,
    busy,
    formError,
    strength,
    strengthLabel,
  };
}
