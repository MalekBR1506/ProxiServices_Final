import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

import { useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';

import { verifyStrings } from './strings';
import {
  describeVerifyFailure,
  isCodeComplete,
  RESEND_COOLDOWN_SECONDS,
  resendCodeRequest,
  sanitizeCode,
  verifyEmailRequest,
} from './verify-email';

// State of the banner that asks for the code sent by email: the code being typed, the buttons "Vérifier"
// and "Renvoyer le code", and what to tell the user. After a good code, the user that the phone keeps is
// replaced by the one of the server (emailVerified true), and the banner goes away.
// Every hook is called on its own line at the top level (React Compiler).
export function useVerifyEmail() {
  const toast = useToast();
  const { token, signIn } = useAuth();
  const [code, setCode] = useState('');
  // Under the field: a refused code, no network...
  const [error, setError] = useState<string | undefined>(undefined);
  // A good news under the field: "Un nouveau code vous a été envoyé."
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  // Seconds before "Renvoyer le code" can be used again; 0 when it can.
  const [secondsLeft, setSecondsLeft] = useState(0);

  const counting = secondsLeft > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => setSecondsLeft((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [counting]);

  const changeCode = (text: string) => {
    setCode(sanitizeCode(text));
    // The user is typing again: the old message is out of date.
    setError(undefined);
    setNotice(undefined);
  };

  const submit = async () => {
    if (verifying) return;
    Keyboard.dismiss();
    if (!isCodeComplete(code)) {
      setError(verifyStrings.incomplete);
      return;
    }
    setVerifying(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const user = await verifyEmailRequest(code);
      // Same token, the new user: the banner reads `emailVerified` and goes away.
      if (token) await signIn(token, user);
      toast.show(verifyStrings.verified, 'success');
    } catch (failure) {
      setError(describeVerifyFailure(failure));
    } finally {
      setVerifying(false);
    }
  };

  const resend = async () => {
    if (resending || counting) return;
    Keyboard.dismiss();
    setResending(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await resendCodeRequest();
      setCode('');
      setNotice(verifyStrings.resent);
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
    } catch (failure) {
      setError(describeVerifyFailure(failure));
    } finally {
      setResending(false);
    }
  };

  return { code, changeCode, error, notice, verifying, resending, secondsLeft, submit, resend };
}
