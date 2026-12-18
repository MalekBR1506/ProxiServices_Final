import { useState } from 'react';
import { Keyboard } from 'react-native';

import { useToast } from '@/components/ui';

import { validateBooking, type BookingDraft, type Time } from './form';
import type { BookingStrings } from './strings';

// State of the booking form. Errors show once the user tried to confirm, then follow what they type.
// Every hook is called on its own line (React Compiler). Step 2 sends the draft to the API.
export function useBookingForm(
  initial: Readonly<{ serviceId: string | null; description: string }>,
  strings: BookingStrings,
) {
  const toast = useToast();
  const [serviceId, setServiceId] = useState(initial.serviceId);
  const [day, setDay] = useState<Date | null>(null);
  const [time, setTime] = useState<Time | null>(null);
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState(initial.description);
  // The moment of the last try: null until "Confirmer" was pressed once.
  const [triedAt, setTriedAt] = useState<Date | null>(null);

  const draft: BookingDraft = { serviceId, day, time, address, description };
  const errors = triedAt ? validateBooking(draft, triedAt) : {};

  const submit = () => {
    Keyboard.dismiss();
    const now = new Date();
    setTriedAt(now);
    if (Object.keys(validateBooking(draft, now)).length === 0) toast.show(strings.notSentYet);
  };

  return {
    serviceId,
    setServiceId,
    day,
    setDay,
    time,
    setTime,
    address,
    setAddress,
    description,
    setDescription,
    errors,
    submit,
  };
}
