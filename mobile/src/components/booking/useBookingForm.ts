import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import { useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { useApiGet } from '@/lib/useApi';

import { composeAddress, pickedAddressToApply } from './address';
import {
  isTaken,
  sameTime,
  slotsFor,
  takenPath,
  validateBooking,
  type BookingDraft,
  type Time,
} from './form';
import type { BookingStrings } from './strings';
import { buildBookingBody, readSubmitError, type ServerErrors } from './submit';

// State of the booking form, its summary and its sending to POST /api/bookings. Errors show once the user tried
// to confirm, then follow what they type; an error of the server stays until its field changes.
// Every hook is called on its own line (React Compiler).
export function useBookingForm(
  providerId: string,
  initial: Readonly<{
    serviceId: string | null;
    description: string;
    // The address chosen on the map (pick-address screen), and when: it is put in the field once.
    picked?: Readonly<{ address: string; at: string }>;
    slot?: Readonly<{ day: string; time: Time }> | null;
  }>,
  strings: BookingStrings,
) {
  const toast = useToast();
  const router = useRouter();
  const [serviceId, setServiceId] = useState(initial.serviceId);
  const [day, setDay] = useState<string | null>(initial.slot?.day ?? null);
  const [chosenTime, setTime] = useState<Time | null>(initial.slot?.time ?? null);
  // The place chosen on the map (its name), and the optional details (floor, door...). The address
  // that is sent is both: there is no typed address field.
  const [place, setPlace] = useState('');
  const [details, setDetails] = useState('');
  const [description, setDescription] = useState(initial.description);
  // The `at` of the map address already put in the field.
  const [appliedAt, setAppliedAt] = useState('');
  // The moment of the last try: null until "Confirmer" was pressed once.
  const [triedAt, setTriedAt] = useState<Date | null>(null);
  const [serverErrors, setServerErrors] = useState<ServerErrors>({});
  // Back from the map with an address: it replaces the one in the field, once.
  const fromMap = pickedAddressToApply(
    initial.picked?.address ?? '',
    initial.picked?.at ?? '',
    appliedAt,
  );
  if (fromMap !== null) {
    setAppliedAt(initial.picked?.at ?? '');
    setPlace(fromMap);
    setServerErrors((current) => ({ ...current, address: undefined }));
  }
  const [status, setStatus] = useState<'editing' | 'review' | 'sending' | 'sent'>('editing');
  // Set at once, unlike the state: a second tap before the next render sends nothing.
  const busy = useRef(false);
  // The booked slots of the chosen day. Until they arrive, or if they can not be read, every slot is
  // offered and the server still refuses a taken one.
  const booked = useApiGet<{ taken: string[] }>(day ? takenPath(providerId, day) : null);
  const taken = booked.data?.taken ?? [];
  // A chosen time that turns out to be taken (a link, or a refused request) counts as not chosen.
  const time = chosenTime && day && isTaken(day, chosenTime, taken) ? null : chosenTime;

  const address = composeAddress(place, details);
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
      // Somebody was faster: the list of taken slots is read again.
      if (fields.time === 'slotTaken') booked.refresh();
      if (failure) toast.show(strings.failures[failure], 'error');
    }
  };

  // True when the draft can be sent now. If not, the form shows why.
  const check = () => {
    const now = new Date();
    setTriedAt(now);
    setServerErrors({});
    return Object.keys(validateBooking(draft, now)).length === 0;
  };

  // "Continuer": nothing is sent, the summary opens.
  const review = () => {
    Keyboard.dismiss();
    if (check()) setStatus('review');
  };

  // "Confirmer" on the summary. Checked again: the chosen hour may have passed while reading.
  const confirm = () => {
    if (busy.current) return;
    if (check()) {
      void send();
      return;
    }
    setStatus('editing');
    toast.show(strings.failures.fields, 'error');
  };

  // "Modifier". Ignored while sending.
  const edit = () => setStatus((current) => (current === 'review' ? 'editing' : current));

  return {
    serviceId,
    setServiceId: (value: string) => {
      setServiceId(value);
      forget('serviceId');
    },
    day,
    // A time that the new day does not offer is dropped.
    setDay: (value: string) => {
      setDay(value);
      if (time && !slotsFor(value, new Date()).some((slot) => sameTime(slot, time))) setTime(null);
      forget('day');
      forget('time');
    },
    time,
    taken,
    setTime: (value: Time) => {
      setTime(value);
      forget('time');
    },
    address,
    place,
    details,
    setDetails: (value: string) => {
      setDetails(value);
      forget('address');
    },
    description,
    setDescription: (value: string) => {
      setDescription(value);
      forget('description');
    },
    errors,
    serverErrors,
    reviewing: status !== 'editing',
    sending: status === 'sending',
    sent: status === 'sent',
    review,
    confirm,
    edit,
  };
}
