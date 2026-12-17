// The delegations of Greater Tunis a provider can choose (the `delegation` of the provider profile).
//
// This is a COPY of server/prisma/data/delegations.ts (name, governorate and the coordinates of the
// centre): the server only accepts these exact spellings (docs/api-contract.md, "Update the profile"),
// and the mobile app has no route to ask for the list. The coordinates are where the location picker
// starts the map when the provider has no saved point. __tests__/delegations.test.ts reads the server
// file and fails if the two lists differ: when you change one, change the other.

export type Governorate = 'Tunis' | 'Ariana' | 'Ben Arous' | 'Manouba';

export type Delegation = Readonly<{
  name: string;
  governorate: Governorate;
  latitude: number;
  longitude: number;
}>;

export const DELEGATIONS: readonly Delegation[] = [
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
  { name: 'Oued Ellil', governorate: 'Manouba', latitude: 36.8298, longitude: 10.0129 },
  { name: 'Tebourba', governorate: 'Manouba', latitude: 36.822, longitude: 9.859 },
  { name: 'Djedeida', governorate: 'Manouba', latitude: 36.8493, longitude: 9.9353 },
];

export function isDelegation(value: string): boolean {
  return DELEGATIONS.some((delegation) => delegation.name === value);
}

// The centre of a delegation, or null for a name that is not in the list.
export function delegationCentre(name: string): { latitude: number; longitude: number } | null {
  const found = DELEGATIONS.find((delegation) => delegation.name === name);
  return found ? { latitude: found.latitude, longitude: found.longitude } : null;
}
