import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Keyboard } from 'react-native';

import { useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';

import { markCodeSent } from './code-timer';
import {
  checkResetCodeRequest,
  describeResetFailure,
  forgotPasswordRequest,
  passwordsMatch,
  previousStep,
  RESET_RESEND_SECONDS,
  resetPasswordRequest,
  secondsUntil,
  shownConfirmError,
  type ResetStep,
} from './password-reset';
import { authErrors, authStrings, resetStrings } from './strings';
import { useTransientNotice } from './useTransientNotice';
import { passwordStrength, validateEmail, validatePassword } from './validation';
import { isCodeComplete, sanitizeCode } from './verify-email';

// State of the "forgot password" screen: email, then code, then new password, in one screen so the
// email and the code never go in a route. After a good answer, signIn stores the session and the root
// layout opens the tabs of the role. Every hook is called on its own line (React Compiler).
export function useForgotPassword() {
  const router = useRouter();
  const toast = useToast();
  const { signIn } = useAuth();
  const [step, setStep] = useState<ResetStep>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  // The error under the confirmation shows once the field was left (or the form was sent).
  const [confirmationLeft, setConfirmationLeft] = useState(false);
  const [sentAt, setSentAt] = useState<number | null>(null);
  // Under the field of the current step.
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  // Above the button: no network, too many tries...
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useTransientNotice();
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  // When "Renvoyer le code" can be used again, and how long that is from now.
  const [resendAt, setResendAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (resendAt === 0) return;
    const timer = setInterval(() => setSecondsLeft(secondsUntil(resendAt, Date.now())), 500);
    return () => clearInterval(timer);
  }, [resendAt]);

  const clearMessages = () => {
    setFieldError(undefined);
    setFormError(undefined);
    setNotice(undefined);
  };

  const goTo = (next: ResetStep) => {
    clearMessages();
    setStep(next);
  };

  const goBack = () => {
    const before = previousStep(step);
    if (before) goTo(before);
    else if (router.canGoBack()) router.back();
    else router.replace('/login');
  };

  // The Android back button does the same as the arrow of the screen.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      const before = previousStep(step);
      if (!before) return false;
      setFieldError(undefined);
      setFormError(undefined);
      setNotice(undefined);
      setStep(before);
      return true;
    });
    return () => subscription.remove();
  }, [step, setNotice]);

  const fail = (error: unknown) => {
    const failure = describeResetFailure(error);
    if (failure.step) setStep(failure.step);
    if (failure.field) setFieldError(failure.message);
    else setFormError(failure.message);
  };

  const startCooldown = () => {
    markCodeSent(email);
    setSentAt(Date.now());
    setResendAt(Date.now() + RESET_RESEND_SECONDS * 1000);
    setSecondsLeft(RESET_RESEND_SECONDS);
  };

  const submitEmail = async () => {
    const invalid = validateEmail(email);
    if (invalid) {
      setFieldError(authErrors.email[invalid]);
      return;
    }
    setBusy(true);
    try {
      await forgotPasswordRequest(email);
      setCode('');
      startCooldown();
      goTo('code');
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async () => {
    if (!isCodeComplete(code)) {
      setFieldError(resetStrings.incomplete);
      return;
    }
    setBusy(true);
    try {
      // A wrong code is refused here, before the user types a new password.
      await checkResetCodeRequest(email, code);
      goTo('password');
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = async () => {
    const invalid = validatePassword(password);
    if (invalid) {
      setFieldError(authErrors.password[invalid]);
      return;
    }
    if (!passwordsMatch(password, confirmation)) {
      setConfirmationLeft(true);
      return;
    }
    setBusy(true);
    try {
      const answer = await resetPasswordRequest(email, code, password);
      await signIn(answer.token, answer.user);
      toast.show(resetStrings.done, 'success');
    } catch (error) {
      fail(error);
      setBusy(false);
    }
  };

  const submit = () => {
    if (busy) return;
    Keyboard.dismiss();
    clearMessages();
    if (step === 'email') void submitEmail();
    else if (step === 'code') void submitCode();
    else void submitPassword();
  };

  const resend = async () => {
    if (resending || secondsLeft > 0) return;
    setResending(true);
    clearMessages();
    try {
      await forgotPasswordRequest(email);
      setCode('');
      setNotice(resetStrings.resent);
      startCooldown();
    } catch (error) {
      fail(error);
    } finally {
      setResending(false);
    }
  };

  const strength = password.length > 0 ? passwordStrength(password) : undefined;
  const strengthLabel = strength ? authStrings.strength[strength as 1 | 2 | 3 | 4] : undefined;

  return {
    step,
    email,
    changeEmail: (text: string) => {
      setEmail(text);
      clearMessages();
    },
    code,
    changeCode: (text: string) => {
      setCode(sanitizeCode(text));
      clearMessages();
    },
    password,
    changePassword: (text: string) => {
      setPassword(text);
      clearMessages();
    },
    confirmation,
    changeConfirmation: (text: string) => {
      setConfirmation(text);
    },
    leaveConfirmation: () => setConfirmationLeft(true),
    mismatch: shownConfirmError(password, confirmation, confirmationLeft),
    // On the last step the button waits until the two typings of the password are the same.
    canSubmit: step !== 'password' || passwordsMatch(password, confirmation),
    sentAt,
    changeAddress: () => goTo('email'),
    strength,
    strengthLabel,
    fieldError,
    formError,
    notice,
    busy,
    resending,
    secondsLeft,
    submit,
    resend,
    goBack,
  };
}
