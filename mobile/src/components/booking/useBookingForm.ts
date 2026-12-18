import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import { useToast } from '@/components/ui';
import { api } from '@/lib/api';

import { validateBooking, type BookingDraft, type Time } from './form';
import type { BookingStrings } from './strings';
import { buildBookingBody, readSubmitError, type ServerErrors } from './submit';

// State of the booking form and its sending to POST /api/bookings. Errors show once the user tried
// to confirm, then follow what they type; an error of the server stays until its field changes.
// Every hook is called on its own line (React Compiler).
export function useBookingForm(
  providerId: string,
  initial: Readonly<{ serviceId: string | null; description: string }>,
  strings: BookingStrings,
) {
  const toast = useToast();
  const router = useRouter();
  const [serviceId, setServiceId] = useState(initial.serviceId);
  const [day, setDay] = useState<Date | null>(null);
  const [time, setTime] = useState<Time | null>(null);
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState(initial.description);
  // The moment of the last try: null until "Confirmer" was pressed once.
  const [triedAt, setTriedAt] = useState<Date | null>(null);
  const [serverErrors, setServerErrors] = useState<ServerErrors>({});
  const [status, setStatus] = useState<'editing' | 'sending' | 'sent'>('editing');
  // Set at once, unlike the state: a second tap before the next render sends nothing.
  const busy = useRef(false);

  const draft: BookingDraft = { serviceId, day, time, address, description };
  const errors = triedAt ? validateBooking(draft, triedAt) : {};

  const forget = (field: keyof ServerErrors) =>
    setServerErrors((current) => ({ ...current, [field]: undefined }));

  const send = async () => {
    const body = buildBookingBody(providerId, draft);
    if (!body) return;
    busy.current = true;
    setStatus('sending');
    try {
      await api.post('/api/bookings', body);
      setStatus('sent');
      toast.show(strings.sent);
      // The form is replaced: going back can not show it again. The toast stays over the new screen.
      router.replace('/bookings');
    } catch (error) {
      const { fields, failure } = readSubmitError(error);
      setServerErrors(fields);
      setStatus('editing');
      busy.current = false;
      if (failure) toast.show(strings.failures[failure], 'error');
    }
  };

  const submit = () => {
    Keyboard.dismiss();
    if (busy.current) return;
    const now = new Date();
    setTriedAt(now);
    setServerErrors({});
    if (Object.keys(validateBooking(draft, now)).length === 0) void send();
  };

  return {
    serviceId,
    setServiceId: (value: string) => {
      setServiceId(value);
      forget('serviceId');
    },
    day,
    setDay: (value: Date) => {
      setDay(value);
      forget('time');
    },
    time,
    setTime: (value: Time) => {
      setTime(value);
      forget('time');
    },
    address,
    setAddress: (value: string) => {
      setAddress(value);
      forget('address');
    },
    description,
    setDescription: (value: string) => {
      setDescription(value);
      forget('description');
    },
    errors,
    serverErrors,
    sending: status === 'sending',
    sent: status === 'sent',
    submit,
  };
}
