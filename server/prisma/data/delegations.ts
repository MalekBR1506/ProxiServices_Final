// Main delegations of the 4 governorates of Greater Tunis, with centre coordinates.
// Shared list: the seed, the provider search and the app all use it.
//
// Sources: coordinates are the centre of the main town of each delegation, taken from
// OpenStreetMap (Nominatim) and cross-checked with Wikipedia. Rounded to 4 decimals (about 10 m).
// Entries marked "approximate" are those where the two sources differ by more than 2 km.

export type Governorate = 'Tunis' | 'Ariana' | 'Ben Arous' | 'Manouba';

export interface Delegation {
  name: string;
  governorate: Governorate;
  latitude: number;
  longitude: number;
}

export const delegations = [
  // Tunis
  { name: 'Tunis', governorate: 'Tunis', latitude: 36.8002, longitude: 10.1858 },
  { name: 'Le Bardo', governorate: 'Tunis', latitude: 36.8143, longitude: 10.1374 },
  { name: 'La Marsa', governorate: 'Tunis', latitude: 36.8791, longitude: 10.3277 },
  { name: 'Carthage', governorate: 'Tunis', latitude: 36.8548, longitude: 10.331 },
  { name: 'La Goulette', governorate: 'Tunis', latitude: 36.8159, longitude: 10.3042 },
  { name: 'Le Kram', governorate: 'Tunis', latitude: 36.8348, longitude: 10.3182 },
  { name: 'Sidi Bou Said', governorate: 'Tunis', latitude: 36.8711, longitude: 10.3491 },
  { name: 'Sidi Hassine', governorate: 'Tunis', latitude: 36.7708, longitude: 10.1103 },

  // Ariana
  { name: 'Ariana Ville', governorate: 'Ariana', latitude: 36.8587, longitude: 10.1882 },
  { name: 'La Soukra', governorate: 'Ariana', latitude: 36.875, longitude: 10.2454 },
  { name: 'Raoued', governorate: 'Ariana', latitude: 36.9536, longitude: 10.1892 },
  { name: 'Sidi Thabet', governorate: 'Ariana', latitude: 36.9085, longitude: 10.0425 },
  { name: 'Ettadhamen', governorate: 'Ariana', latitude: 36.8338, longitude: 10.1061 },

  // Ben Arous
  { name: 'Ben Arous', governorate: 'Ben Arous', latitude: 36.7517, longitude: 10.2245 },
  { name: 'Radès', governorate: 'Ben Arous', latitude: 36.7679, longitude: 10.2725 },
  { name: 'Ezzahra', governorate: 'Ben Arous', latitude: 36.7404, longitude: 10.3029 },
  { name: 'Mégrine', governorate: 'Ben Arous', latitude: 36.7703, longitude: 10.2316 },
  { name: 'Hammam Lif', governorate: 'Ben Arous', latitude: 36.7314, longitude: 10.3364 },
  { name: 'El Mourouj', governorate: 'Ben Arous', latitude: 36.7198, longitude: 10.2192 },
  { name: 'Fouchana', governorate: 'Ben Arous', latitude: 36.6987, longitude: 10.1694 },
  { name: 'Mohamedia', governorate: 'Ben Arous', latitude: 36.6797, longitude: 10.157 },

  // Manouba
  { name: 'Manouba', governorate: 'Manouba', latitude: 36.8113, longitude: 10.0947 },
  { name: 'Den Den', governorate: 'Manouba', latitude: 36.8053, longitude: 10.1122 },
  { name: 'Douar Hicher', governorate: 'Manouba', latitude: 36.8237, longitude: 10.0961 },
  // approximate: OpenStreetMap and Wikipedia differ by about 3 km
  { name: 'Oued Ellil', governorate: 'Manouba', latitude: 36.8298, longitude: 10.0129 },
  // approximate: OpenStreetMap and Wikipedia differ by about 2.6 km
  { name: 'Tebourba', governorate: 'Manouba', latitude: 36.822, longitude: 9.859 },
  { name: 'Djedeida', governorate: 'Manouba', latitude: 36.8493, longitude: 9.9353 },
] as const satisfies readonly Delegation[];

export type DelegationName = (typeof delegations)[number]['name'];

// The code of each governorate in the database (the `Governorate` enum of schema.prisma).
export const GOVERNORATE_CODES = {
  Tunis: 'TUNIS',
  Ariana: 'ARIANA',
  'Ben Arous': 'BEN_AROUS',
  Manouba: 'MANOUBA',
} as const satisfies Record<Governorate, string>;

// The delegation of this name (the names are exact, as in the list), or undefined.
export function findDelegation(name: string): Delegation | undefined {
  return delegations.find((delegation) => delegation.name === name);
}
