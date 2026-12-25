import * as Location from 'expo-location';
import { useEffect, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type MapView from 'react-native-maps';
import type { LongPressEvent, MapPressEvent } from 'react-native-maps';

import { pickLanguage } from '@/i18n';
import { useApiGet } from '@/lib/useApi';

import { useDebouncedValue } from '../search/useDebouncedValue';
import { locateMe, regionFor, type Coordinates } from '../provider/location';
import {
  isQueryReady,
  parseDetectedPlace,
  parsePlaces,
  pickedFromPoint,
  pickedFromResult,
  placePath,
  regionForRadius,
  searchPath,
  type PickedPlace,
  type PlaceResult,
} from './picker';

const SEARCH_DELAY_MS = 400;

// The state of the MapPicker: the search field with its suggestions (GET /api/geo/search), the
// pin on the map, and "Ma position". The point itself belongs to the parent (`value`, `onChange`),
// so the same picker can feed a form.
export function useMapPicker({
  mapRef,
  value,
  onChange,
  radiusKm,
}: Readonly<{
  mapRef: RefObject<MapView | null>;
  value: PickedPlace | null;
  onChange: (place: PickedPlace) => void;
  // Set when the picker shows a radius: the map then zooms to show the whole circle.
  radiusKm?: number;
}>) {
  const { i18n } = useTranslation();
  const [query, setQuery] = useState('');
  // The suggestions are shown while the user types, and hidden once a place is chosen.
  const [open, setOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  // Why "Ma position" failed; the component shows the text of the reason.
  const [locateError, setLocateError] = useState<'denied' | 'blocked' | 'failed' | null>(null);
  const debounced = useDebouncedValue(query, SEARCH_DELAY_MS);

  const path = open ? searchPath(debounced, pickLanguage(i18n.language)) : null;
  const search = useApiGet<unknown>(path);
  const waiting = open && isQueryReady(query) && query !== debounced;
  const searching = path !== null && search.loading;
  const results: PlaceResult[] = path !== null && !search.loading ? parsePlaces(search.data) : [];
  const failed = path !== null && !search.loading && search.error;
  const empty = path !== null && !search.loading && !search.error && results.length === 0;

  // A pin placed by hand has no name: its area is asked, and once it is known the place is given
  // back to the parent with its name (so a booking gets "Ezzahra, Ben Arous", not coordinates).
  // Nothing happens if the pin was moved again in the meantime: the path, and so the answer, changed.
  const handPin = value !== null && value.label === null ? value : null;
  const detection = useApiGet<unknown>(
    handPin ? placePath(handPin, pickLanguage(i18n.language)) : null,
  );
  const detecting = handPin !== null && detection.loading;
  const handLatitude = handPin?.latitude;
  const handLongitude = handPin?.longitude;
  const detectedLabel =
    handPin !== null && !detection.loading && !detection.error
      ? (parseDetectedPlace(detection.data)?.label ?? null)
      : null;
  useEffect(() => {
    if (detectedLabel === null || handLatitude === undefined || handLongitude === undefined) return;
    onChange({ latitude: handLatitude, longitude: handLongitude, label: detectedLabel });
  }, [detectedLabel, handLatitude, handLongitude, onChange]);

  const moveMap = (centre: Coordinates, zoomed: boolean) => {
    const region =
      radiusKm === undefined ? regionFor({ centre, zoomed }) : regionForRadius(centre, radiusKm);
    mapRef.current?.animateToRegion(region, 400);
  };

  const changeQuery = (text: string) => {
    setQuery(text);
    setOpen(true);
  };

  const clearQuery = () => {
    setQuery('');
    setOpen(false);
  };

  const choose = (result: PlaceResult) => {
    const place = pickedFromResult(result);
    setQuery(result.name);
    setOpen(false);
    setLocateError(null);
    onChange(place);
    moveMap(place, true);
  };

  // A tap on the map or the end of a drag of the pin: a place without a name.
  const place = (point: Coordinates) => {
    setOpen(false);
    setLocateError(null);
    onChange(pickedFromPoint(point));
  };

  // A tap and a long press (holding a finger) both place the pin.
  const onMapPress = (event: MapPressEvent | LongPressEvent) => place(event.nativeEvent.coordinate);

  const findMyPosition = async () => {
    if (locating) return;
    setLocating(true);
    setLocateError(null);
    setOpen(false);
    const result = await locateMe(Location);
    setLocating(false);
    if (!result.ok) {
      setLocateError(result.reason);
      return;
    }
    onChange(pickedFromPoint(result.point));
    moveMap(result.point, true);
  };

  return {
    query,
    value,
    results,
    // The three states of the list under the field.
    searching: searching || waiting,
    // The name of the pin placed by hand is being asked.
    detecting,
    failed,
    empty,
    open,
    locating,
    locateError,
    changeQuery,
    clearQuery,
    choose,
    place,
    onMapPress,
    findMyPosition,
    retry: search.refresh,
  };
}
