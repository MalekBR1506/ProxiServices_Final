import { useRef, useState, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';

import { useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';

import { describeFailure, loginRequest } from './requests';
import { authErrors } from './strings';
import { validateEmail } from './validation';

type Field = 'email' | 'password';
type InputRef = ComponentRef<typeof TextInput>;

// State of the login screen. The checks are light (the server answers "wrong email or password" for
// everything else): an email that looks like one, and a password that is not empty. After a good
// answer, signIn stores the session and the root layout opens the tabs of the role (lib/auth-routes).
export function useLoginForm() {
  const toast = useToast();
  const { signIn } = useAuth();
  const [values, setValues] = useState({ email: '', password: '' });
  const [touched, setTouched] = useState({ email: false, password: false });
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<Partial<Record<Field, string>>>({});

  // One useRef per line, at the top level of the hook: the React Compiler caches an object and the
  // hooks inside it would be skipped on the next render ("Rendered fewer hooks than expected").
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);
  const refs = { email: emailRef, password: passwordRef };

  const emailCode = validateEmail(values.email);
  const passwordMissing = values.password.length === 0;

  const errorText = (field: Field): string | undefined => {
    const shown = touched[field] || submitted;
    if (field === 'email') {
      if (shown && emailCode) return authErrors.email[emailCode];
    } else if (shown && passwordMissing) {
      return authErrors.password.required;
    }
    return serverError[field];
  };

  const submit = async () => {
    if (busy) return;
    setSubmitted(true);
    setServerError({});
    if (emailCode) return refs.email.current?.focus();
    if (passwordMissing) return refs.password.current?.focus();

    setBusy(true);
    try {
      const answer = await loginRequest(values.email, values.password);
      await signIn(answer.token, answer.user);
    } catch (error) {
      const failure = describeFailure(error);
      setServerError(failure.fields);
      if (failure.general) toast.show(failure.general, 'error');
      setBusy(false);
    }
  };

  const fieldProps = (field: Field, next?: Field) => ({
    value: values[field],
    onChangeText: (text: string) => {
      setValues((current) => ({ ...current, [field]: text }));
      setServerError((current) => ({ ...current, [field]: undefined }));
    },
    onBlur: () => setTouched((current) => ({ ...current, [field]: true })),
    error: errorText(field),
    ref: refs[field],
    returnKeyType: next ? ('next' as const) : ('done' as const),
    submitBehavior: next ? ('submit' as const) : ('blurAndSubmit' as const),
    onSubmitEditing: next ? () => refs[next].current?.focus() : submit,
  });

  return { fieldProps, submit, busy };
}
