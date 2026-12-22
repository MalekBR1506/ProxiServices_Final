import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { PickedPlace } from '../map-picker/picker';
import { addressFromPlace, pickedParams } from './address';

// State of the "Adresse sur la carte" screen: the place chosen in the MapPicker, and the way back to
// the booking form, which is already open below this screen (dismissTo keeps what was typed).
export function usePickAddress(providerId: string) {
  const router = useRouter();
  const { t } = useTranslation();
  const [place, setPlace] = useState<PickedPlace | null>(null);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const confirm = () => {
    if (place === null) return;
    const address = addressFromPlace(place, (coordinates) =>
      t('bookingAddress.handPosition', { coordinates }),
    );
    router.dismissTo({
      pathname: '/booking/new',
      params: { providerId, ...pickedParams(address, Date.now()) },
    });
  };

  return { place, setPlace, goBack, confirm };
}
