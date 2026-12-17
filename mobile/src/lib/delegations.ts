// The delegations of Greater Tunis a provider can choose (the `delegation` of the provider profile).
//
// This is a COPY of the names in server/prisma/data/delegations.ts (name and governorate only, no
// coordinates): the server only accepts these exact spellings (docs/api-contract.md, "Update the
// profile"), and the mobile app has no route to ask for the list. __tests__/delegations.test.ts reads the
// server file and fails if the two lists differ: when you change one, change the other.

export type Governorate = 'Tunis' | 'Ariana' | 'Ben Arous' | 'Manouba';

export type Delegation = Readonly<{ name: string; governorate: Governorate }>;

export const DELEGATIONS: readonly Delegation[] = [
  // Tunis
  { name: 'Tunis', governorate: 'Tunis' },
  { name: 'Le Bardo', governorate: 'Tunis' },
  { name: 'La Marsa', governorate: 'Tunis' },
  { name: 'Carthage', governorate: 'Tunis' },
  { name: 'La Goulette', governorate: 'Tunis' },
  { name: 'Le Kram', governorate: 'Tunis' },
  { name: 'Sidi Bou Said', governorate: 'Tunis' },
  { name: 'Sidi Hassine', governorate: 'Tunis' },
  // Ariana
  { name: 'Ariana Ville', governorate: 'Ariana' },
  { name: 'La Soukra', governorate: 'Ariana' },
  { name: 'Raoued', governorate: 'Ariana' },
  { name: 'Sidi Thabet', governorate: 'Ariana' },
  { name: 'Ettadhamen', governorate: 'Ariana' },
  // Ben Arous
  { name: 'Ben Arous', governorate: 'Ben Arous' },
  { name: 'Radès', governorate: 'Ben Arous' },
  { name: 'Ezzahra', governorate: 'Ben Arous' },
  { name: 'Mégrine', governorate: 'Ben Arous' },
  { name: 'Hammam Lif', governorate: 'Ben Arous' },
  { name: 'El Mourouj', governorate: 'Ben Arous' },
  { name: 'Fouchana', governorate: 'Ben Arous' },
  { name: 'Mohamedia', governorate: 'Ben Arous' },
  // Manouba
  { name: 'Manouba', governorate: 'Manouba' },
  { name: 'Den Den', governorate: 'Manouba' },
  { name: 'Douar Hicher', governorate: 'Manouba' },
  { name: 'Oued Ellil', governorate: 'Manouba' },
  { name: 'Tebourba', governorate: 'Manouba' },
  { name: 'Djedeida', governorate: 'Manouba' },
];

export function isDelegation(value: string): boolean {
  return DELEGATIONS.some((delegation) => delegation.name === value);
}
