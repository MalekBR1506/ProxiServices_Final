import type { Governorate } from '@/app/generated/prisma/client';
import { governorateInfo, GOVERNORATES, placeOf, type Point } from '@/lib/geo';

import { dominantScript } from './reply-script';
import type { ChatLanguage } from './types';

// The place the chatbot searches in. The app sends the saved position of the client (`lat`, `lng`) or,
// when the client changes the place, a governorate (one of the 24): its capital is then the position.
// The bot says the place in one line, in the language and letters of the client, and the app shows a
// chip to change it. The derja texts are not validated by a native speaker yet.

export type PlaceVariant = 'fr' | 'en' | 'ar' | 'derjaLatin' | 'derjaArabic';

// Arabic letters get the Arabic text, anything else the Latin one (derja follows the letters of the reply).
export function placeVariant(language: ChatLanguage, reply: string): PlaceVariant {
  if (language === 'fr' || language === 'en' || language === 'ar') return language;
  return dominantScript(reply) === 'arabic' ? 'derjaArabic' : 'derjaLatin';
}

export const GOVERNORATE_CODES = GOVERNORATES.map(({ code }) => code) as [
  Governorate,
  ...Governorate[],
];

// The position of a search: the point sent by the app, or the capital of the chosen governorate.
export function searchPosition(
  point: { lat: number; lng: number } | undefined,
  governorate: Governorate | undefined,
): { lat: number; lng: number } | undefined {
  if (point) return point;
  if (!governorate) return undefined;
  const { capital } = governorateInfo(governorate);
  return { lat: capital.latitude, lng: capital.longitude };
}

export type PlaceLine = {
  governorate: Governorate;
  // The name of the governorate in the language of the client.
  name: string;
  // "Fi Ben Arous, sa7 ?"
  text: string;
  // The label of the chip that changes the place.
  changeLabel: string;
};

const TEXT: Record<PlaceVariant, (name: string) => string> = {
  fr: (name) => `À ${name}, c'est bien ça ?`,
  en: (name) => `In ${name}, right?`,
  ar: (name) => `في ${name}، صحيح؟`,
  derjaLatin: (name) => `Fi ${name}, sa7 ?`,
  derjaArabic: (name) => `في ${name}، صح ؟`,
};

const CHANGE: Record<PlaceVariant, string> = {
  fr: 'Changer',
  en: 'Change',
  ar: 'تغيير',
  derjaLatin: 'Beddel',
  derjaArabic: 'بدّل',
};

// The place line for a position, or null when there is no position or it is not in Tunisia.
export function placeLine(
  position: { lat: number; lng: number } | undefined,
  variant: PlaceVariant,
): PlaceLine | null {
  if (!position) return null;
  const point: Point = { latitude: position.lat, longitude: position.lng };
  const place = placeOf(point);
  if (!place) return null;
  const info = governorateInfo(place.governorate);
  const name =
    variant === 'ar' || variant === 'derjaArabic'
      ? info.nameAr
      : variant === 'en'
        ? info.nameEn
        : info.nameFr;
  return {
    governorate: place.governorate,
    name,
    text: TEXT[variant](name),
    changeLabel: CHANGE[variant],
  };
}
