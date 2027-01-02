import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard } from 'react-native';

import { useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';

import {
  changePasswordRequest,
  describeChangeFailure,
  type ChangeFailure,
} from './change-password';
import { confirmError } from './password-reset';
import { authErrors, authStrings, changeStrings, passwordFieldStrings } from './strings';
import { passwordStrength, validatePassword } from './validation';

// State of the "change password" screen. After a good answer, signIn stores the new token (this phone
// stays logged in) and the screen closes. Every hook is called on its own line (React Compiler).
export function useChangePassword() {
  const router = useRouter();
  const toast = useToast();
  const { signIn } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState<ChangeFailure>({});
  const [busy, setBusy] = useState(false);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const newCode = validatePassword(newPassword);
  const missingCurrent = submitted && currentPassword.length === 0;
  const same = newPassword.length > 0 && newPassword === currentPassword;
  const different = confirmError(newPassword, confirmation);

  const submit = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setSubmitted(true);
    setFailure({});
    if (currentPassword.length === 0 || newCode || same || different) return;

    setBusy(true);
    try {
      const answer = await changePasswordRequest(currentPassword, newPassword);
      await signIn(answer.token, answer.user);
      toast.show(changeStrings.done, 'success');
      goBack();
    } catch (error) {
      setFailure(describeChangeFailure(error));
      setBusy(false);
    }
  };

  const strength = newPassword.length > 0 ? passwordStrength(newPassword) : undefined;

  return {
    currentPassword,
    changeCurrent: (text: string) => {
      setCurrentPassword(text);
      setFailure({});
    },
    newPassword,
    changeNew: (text: string) => {
      setNewPassword(text);
      setFailure({});
    },
    currentError: missingCurrent ? changeStrings.currentRequired : failure.currentPassword,
    newError:
      submitted && newCode
        ? authErrors.password[newCode]
        : submitted && same
          ? passwordFieldStrings.same
          : failure.newPassword,
    confirmation,
    changeConfirmation: (text: string) => {
      setConfirmation(text);
      setFailure({});
    },
    confirmationError: submitted ? different : undefined,
    formError: failure.general,
    strength,
    strengthLabel: strength ? authStrings.strength[strength as 1 | 2 | 3 | 4] : undefined,
    busy,
    submit,
    goBack,
  };
}
