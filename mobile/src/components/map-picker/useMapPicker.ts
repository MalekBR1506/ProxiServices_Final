import * as Location from 'expo-location';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type MapView from 'react-native-maps';
import type { LongPressEvent, MapPressEvent } from 'react-native-maps';

import { pickLanguage } from '@/i18n';
import { useIsOnline } from '@/lib/connectivity';
import { useApiGet } from '@/lib/useApi';

import { locateMe, regionFor, type Coordinates, type LocateFailure } from '../provider/location';
import { useDebouncedValue } from '../search/useDebouncedValue';
import {
  COARSE_ZOOM_DELTA,
  emptyPin,
  isQueryReady,
  namedPin,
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

// What the picker says about the place under the pin:
// 'empty' no pin yet · 'detecting' the name is being asked · 'ready' the place has a name ·
// 'approximate' only the area is named, the pin must be checked · 'none' nothing here (the sea,
// outside Tunisia) · 'error' the name could not be asked (no internet, service down).
export type PinStatus = 'empty' | 'detecting' | 'ready' | 'approximate' | 'none' | 'error';

// The state of the MapPicker: the search field with its suggestions (GET /api/geo/search), the pin on
// the map with its name (GET /api/geo/place), and "Ma position". The place itself belongs to the parent
// (`value`, `onChange`), so the same picker can feed a form.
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
  const language = pickLanguage(i18n.language);
  const online = useIsOnline();
  const [query, setQuery] = useState('');
  // The suggestions are shown while the user types, and hidden once a place is chosen.
  const [open, setOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  // True after "Ma position": the position can be about a street off, so the pin may need a move.
  const [fromGps, setFromGps] = useState(false);
  // Why "Ma position" failed; the component shows the text of the reason.
  const [locateError, setLocateError] = useState<LocateFailure | null>(null);
  // The field was emptied with the cross: it stays empty (the pin does not move) until a new place.
  const [cleared, setCleared] = useState(false);
  // The user chose a place or moved the pin while "Ma position" was still reading the GPS: the
  // precise position must not take the pin back.
  const handled = useRef(false);
  const debounced = useDebouncedValue(query, SEARCH_DELAY_MS);

  // The suggestions are sorted from where the person is looking: the pin, which is the GPS point after
  // "Ma position". No pin yet: no position is sent.
  const near = value === null ? null : { latitude: value.latitude, longitude: value.longitude };
  const path = open ? searchPath(debounced, language, near) : null;
  const search = useApiGet<unknown>(path);
  const waiting = open && isQueryReady(query) && query !== debounced;
  const searching = path !== null && search.loading;
  const results: PlaceResult[] = path !== null && !search.loading ? parsePlaces(search.data) : [];
  const failed = path !== null && !search.loading && search.error;
  const empty = path !== null && !search.loading && !search.error && results.length === 0;

  // A pin placed by hand has no name yet: the server is asked for the place under it, and the answer
  // goes back to the parent with the pin (so a booking gets "Avenue Farhat Hached, Mégrine"). If the
  // pin was moved again in the meantime, the path changed and the old answer is not used.
  const handPin = value !== null && value.label === null ? value : null;
  const detection = useApiGet<unknown>(handPin ? placePath(handPin, language) : null);
  const handLatitude = handPin?.latitude;
  const handLongitude = handPin?.longitude;
  const handNone = handPin?.none === true;
  const detectionDone = handPin !== null && !detection.loading && !detection.error;
  const detectedPlace = detectionDone ? parseDetectedPlace(detection.data) : null;
  const refreshDetection = detection.refresh;
  useEffect(() => {
    if (handLatitude === undefined || handLongitude === undefined || !detectionDone) return;
    const pin = { latitude: handLatitude, longitude: handLongitude };
    if (detectedPlace !== null) onChange(namedPin(pin, detectedPlace));
    else if (!handNone) onChange(emptyPin(pin));
  }, [detectionDone, detectedPlace, handLatitude, handLongitude, handNone, onChange]);

  let status: PinStatus = 'empty';
  if (value !== null) {
    if (value.none === true) status = 'none';
    else if (value.label !== null) status = value.approximate === true ? 'approximate' : 'ready';
    else status = detection.error ? 'error' : 'detecting';
  }

  // The failed asks start again by themselves when the connection is back.
  const refreshSearch = search.refresh;
  const wasOnline = useRef(online);
  useEffect(() => {
    const back = online && !wasOnline.current;
    wasOnline.current = online;
    if (!back) return;
    if (failed) refreshSearch();
    if (status === 'error') refreshDetection();
  }, [online, failed, status, refreshSearch, refreshDetection]);

  // The circle is always fully in view: the map zooms to it when the radius or the pin changes.
  const pinLatitude = value?.latitude;
  const pinLongitude = value?.longitude;
  useEffect(() => {
    if (radiusKm === undefined || pinLatitude === undefined || pinLongitude === undefined) return;
    mapRef.current?.animateToRegion(
      regionForRadius({ latitude: pinLatitude, longitude: pinLongitude }, radiusKm),
      250,
    );
  }, [radiusKm, pinLatitude, pinLongitude, mapRef]);

  const moveMap = (centre: Coordinates) => {
    // With a radius the effect above zooms to the circle.
    if (radiusKm !== undefined) return;
    mapRef.current?.animateToRegion(regionFor({ centre, zoomed: true }), 400);
  };

  const changeQuery = (text: string) => {
    setQuery(text);
    setCleared(false);
    setOpen(true);
  };

  // Empties the field only: the chosen place and the pin stay where they are.
  const clearQuery = () => {
    setQuery('');
    setCleared(true);
    setOpen(false);
  };

  const choose = (result: PlaceResult) => {
    const place = pickedFromResult(result);
    setQuery(result.label);
    setCleared(false);
    setOpen(false);
    setFromGps(false);
    setLocateError(null);
    handled.current = true;
    onChange(place);
    if (place.coarse === true) {
      // A district or a town: zoom in close, so the pin can be put on the building.
      mapRef.current?.animateToRegion(
        {
          latitude: place.latitude,
          longitude: place.longitude,
          latitudeDelta: COARSE_ZOOM_DELTA,
          longitudeDelta: COARSE_ZOOM_DELTA,
        },
        400,
      );
    } else {
      moveMap(place);
    }
  };

  // A tap on the map, a long press or the end of a drag of the pin: a place without a name yet.
  const place = (point: Coordinates) => {
    setOpen(false);
    setCleared(false);
    setFromGps(false);
    setLocateError(null);
    handled.current = true;
    onChange(pickedFromPoint(point));
  };

  // A tap and a long press (holding a finger) both place the pin.
  const onMapPress = (event: MapPressEvent | LongPressEvent) => place(event.nativeEvent.coordinate);

  const findMyPosition = async () => {
    if (locating) return;
    setLocating(true);
    setLocateError(null);
    setOpen(false);
    setCleared(false);
    handled.current = false;
    // The pin shows as soon as the first position is known (the last known one, or a balanced reading
    // within 8 s), and the spinner stops there. The High accuracy reading, about a street better, moves
    // the pin afterwards, unless the user placed it by hand in the meantime.
    const result = await locateMe(Location, {
      accuracy: Location.Accuracy.High,
      onRefine: (point) => {
        if (handled.current) return;
        setFromGps(true);
        onChange(pickedFromPoint(point));
        moveMap(point);
      },
    });
    setLocating(false);
    if (!result.ok) {
      setLocateError(result.reason);
      return;
    }
    if (handled.current) return;
    setFromGps(true);
    onChange(pickedFromPoint(result.point));
    moveMap(result.point);
  };

  // The search field shows what is being typed, and otherwise the place that is chosen. After the
  // cross it stays empty.
  const shownQuery = open || cleared ? query : value !== null ? (value.label ?? '') : query;

  return {
    query: shownQuery,
    online,
    results,
    // Who gave the place on screen: the suggestions being shown, otherwise the chosen place.
    source: results[0]?.source ?? value?.source ?? null,
    // The three states of the list under the field.
    searching: searching || waiting,
    failed,
    empty,
    open,
    status,
    fromGps,
    locating,
    locateError,
    changeQuery,
    clearQuery,
    choose,
    place,
    onMapPress,
    findMyPosition,
    retry: search.refresh,
    retryDetection: refreshDetection,
  };
}
