import type { Governorate } from '@/app/generated/prisma/client';

import { delegations, GOVERNORATE_CODES } from '../../prisma/data/delegations';
import { haversineKm, type Point } from './distance';
import { isInTunisia } from './tunisia';

// The 24 governorates of Tunisia and the place a position belongs to.
//
// APPROXIMATE. The repository has no boundary data for the governorates, so a position is given the
// governorate of the NEAREST REFERENCE POINT, not the governorate whose border contains it. Near a
// border between two governorates the answer can be wrong. The reference points are:
//  - in Greater Tunis (Tunis, Ariana, Ben Arous, Manouba): the centres of the 27 delegations of
//    prisma/data/delegations.ts, so the area is the delegation name, as before;
//  - elsewhere: the capital (chef-lieu) of each of the other 20 governorates, so the area is the
//    name of that town.
// Replace this with a point-in-polygon lookup when official boundaries are added to the repo.
//
// The capital coordinates below are the centres of the towns, rounded to 4 decimals. They are listed
// in docs/database.md so they can be checked against OpenStreetMap.

export interface GovernorateInfo {
  code: Governorate;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  /** The capital (chef-lieu) of the governorate, with the centre of the town. */
  capital: { name: string } & Point;
}

export const GOVERNORATES = [
  {
    code: 'TUNIS',
    nameFr: 'Tunis',
    nameAr: 'تونس',
    nameEn: 'Tunis',
    capital: { name: 'Tunis', latitude: 36.8065, longitude: 10.1815 },
  },
  {
    code: 'ARIANA',
    nameFr: 'Ariana',
    nameAr: 'أريانة',
    nameEn: 'Ariana',
    capital: { name: 'Ariana', latitude: 36.8625, longitude: 10.1956 },
  },
  {
    code: 'BEN_AROUS',
    nameFr: 'Ben Arous',
    nameAr: 'بن عروس',
    nameEn: 'Ben Arous',
    capital: { name: 'Ben Arous', latitude: 36.7531, longitude: 10.2189 },
  },
  {
    code: 'MANOUBA',
    nameFr: 'Manouba',
    nameAr: 'منوبة',
    nameEn: 'Manouba',
    capital: { name: 'Manouba', latitude: 36.8101, longitude: 10.0956 },
  },
  {
    code: 'NABEUL',
    nameFr: 'Nabeul',
    nameAr: 'نابل',
    nameEn: 'Nabeul',
    capital: { name: 'Nabeul', latitude: 36.4561, longitude: 10.7376 },
  },
  {
    code: 'ZAGHOUAN',
    nameFr: 'Zaghouan',
    nameAr: 'زغوان',
    nameEn: 'Zaghouan',
    capital: { name: 'Zaghouan', latitude: 36.4029, longitude: 10.1429 },
  },
  {
    code: 'BIZERTE',
    nameFr: 'Bizerte',
    nameAr: 'بنزرت',
    nameEn: 'Bizerte',
    capital: { name: 'Bizerte', latitude: 37.2744, longitude: 9.8739 },
  },
  {
    code: 'BEJA',
    nameFr: 'Béja',
    nameAr: 'باجة',
    nameEn: 'Beja',
    capital: { name: 'Béja', latitude: 36.7256, longitude: 9.1817 },
  },
  {
    code: 'JENDOUBA',
    nameFr: 'Jendouba',
    nameAr: 'جندوبة',
    nameEn: 'Jendouba',
    capital: { name: 'Jendouba', latitude: 36.5011, longitude: 8.7802 },
  },
  {
    code: 'KEF',
    nameFr: 'Le Kef',
    nameAr: 'الكاف',
    nameEn: 'Kef',
    capital: { name: 'Le Kef', latitude: 36.1742, longitude: 8.7049 },
  },
  {
    code: 'SILIANA',
    nameFr: 'Siliana',
    nameAr: 'سليانة',
    nameEn: 'Siliana',
    capital: { name: 'Siliana', latitude: 36.0849, longitude: 9.3708 },
  },
  {
    code: 'SOUSSE',
    nameFr: 'Sousse',
    nameAr: 'سوسة',
    nameEn: 'Sousse',
    capital: { name: 'Sousse', latitude: 35.8256, longitude: 10.636 },
  },
  {
    code: 'MONASTIR',
    nameFr: 'Monastir',
    nameAr: 'المنستير',
    nameEn: 'Monastir',
    capital: { name: 'Monastir', latitude: 35.7643, longitude: 10.8113 },
  },
  {
    code: 'MAHDIA',
    nameFr: 'Mahdia',
    nameAr: 'المهدية',
    nameEn: 'Mahdia',
    capital: { name: 'Mahdia', latitude: 35.5047, longitude: 11.0622 },
  },
  {
    code: 'SFAX',
    nameFr: 'Sfax',
    nameAr: 'صفاقس',
    nameEn: 'Sfax',
    capital: { name: 'Sfax', latitude: 34.7406, longitude: 10.7603 },
  },
  {
    code: 'KAIROUAN',
    nameFr: 'Kairouan',
    nameAr: 'القيروان',
    nameEn: 'Kairouan',
    capital: { name: 'Kairouan', latitude: 35.6781, longitude: 10.0963 },
  },
  {
    code: 'KASSERINE',
    nameFr: 'Kasserine',
    nameAr: 'القصرين',
    nameEn: 'Kasserine',
    capital: { name: 'Kasserine', latitude: 35.1676, longitude: 8.8365 },
  },
  {
    code: 'SIDI_BOUZID',
    nameFr: 'Sidi Bouzid',
    nameAr: 'سيدي بوزيد',
    nameEn: 'Sidi Bouzid',
    capital: { name: 'Sidi Bouzid', latitude: 35.0382, longitude: 9.4849 },
  },
  {
    code: 'GABES',
    nameFr: 'Gabès',
    nameAr: 'قابس',
    nameEn: 'Gabes',
    capital: { name: 'Gabès', latitude: 33.8815, longitude: 10.0982 },
  },
  {
    code: 'MEDENINE',
    nameFr: 'Médenine',
    nameAr: 'مدنين',
    nameEn: 'Medenine',
    capital: { name: 'Médenine', latitude: 33.3549, longitude: 10.5055 },
  },
  {
    code: 'TATAOUINE',
    nameFr: 'Tataouine',
    nameAr: 'تطاوين',
    nameEn: 'Tataouine',
    capital: { name: 'Tataouine', latitude: 32.9297, longitude: 10.4518 },
  },
  {
    code: 'GAFSA',
    nameFr: 'Gafsa',
    nameAr: 'قفصة',
    nameEn: 'Gafsa',
    capital: { name: 'Gafsa', latitude: 34.425, longitude: 8.7842 },
  },
  {
    code: 'TOZEUR',
    nameFr: 'Tozeur',
    nameAr: 'توزر',
    nameEn: 'Tozeur',
    capital: { name: 'Tozeur', latitude: 33.9197, longitude: 8.1335 },
  },
  {
    code: 'KEBILI',
    nameFr: 'Kébili',
    nameAr: 'قبلي',
    nameEn: 'Kebili',
    capital: { name: 'Kébili', latitude: 33.7044, longitude: 8.969 },
  },
] as const satisfies readonly GovernorateInfo[];

const GREATER_TUNIS: ReadonlySet<Governorate> = new Set(Object.values(GOVERNORATE_CODES));

export function isGovernorate(value: string): value is Governorate {
  return GOVERNORATES.some(({ code }) => code === value);
}

export function governorateInfo(code: Governorate): GovernorateInfo {
  return GOVERNORATES.find((governorate) => governorate.code === code) as GovernorateInfo;
}

interface ReferencePoint extends Point {
  area: string;
  governorate: Governorate;
}

// The 27 delegation centres of Greater Tunis, then the capitals of the 20 other governorates.
export const REFERENCE_POINTS: readonly ReferencePoint[] = [
  ...delegations.map((delegation) => ({
    area: delegation.name,
    governorate: GOVERNORATE_CODES[delegation.governorate],
    latitude: delegation.latitude,
    longitude: delegation.longitude,
  })),
  ...GOVERNORATES.filter(({ code }) => !GREATER_TUNIS.has(code)).map(({ code, capital }) => ({
    area: capital.name,
    governorate: code,
    latitude: capital.latitude,
    longitude: capital.longitude,
  })),
];

export interface Place {
  governorate: Governorate;
  /** A display name: the delegation in Greater Tunis, the capital town elsewhere. */
  area: string;
}

// The governorate and area of a position (APPROXIMATE, see above), or null when the position is not
// in Tunisia (isInTunisia).
export function placeOf(point: Point): Place | null {
  if (!isInTunisia(point)) return null;
  let nearest = REFERENCE_POINTS[0];
  let nearestKm = haversineKm(point, nearest);
  for (const candidate of REFERENCE_POINTS.slice(1)) {
    const km = haversineKm(point, candidate);
    if (km < nearestKm) {
      nearest = candidate;
      nearestKm = km;
    }
  }
  return { governorate: nearest.governorate, area: nearest.area };
}
