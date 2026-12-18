// The 27 delegations of Greater Tunis, as the API knows them: the `delegation` filter of
// GET /api/providers is an exact match on these names (French spelling, in every language).
// Copied from server/prisma/data/delegations.ts (names and governorates only);
// src/__tests__/search-delegations.test.ts fails if the two lists differ.

export type Governorate = 'Tunis' | 'Ariana' | 'Ben Arous' | 'Manouba';

export const GOVERNORATES: readonly Governorate[] = ['Tunis', 'Ariana', 'Ben Arous', 'Manouba'];

export const DELEGATIONS: readonly Readonly<{ name: string; governorate: Governorate }>[] = [
  { name: 'Tunis', governorate: 'Tunis' },
  { name: 'Le Bardo', governorate: 'Tunis' },
  { name: 'La Marsa', governorate: 'Tunis' },
  { name: 'Carthage', governorate: 'Tunis' },
  { name: 'La Goulette', governorate: 'Tunis' },
  { name: 'Le Kram', governorate: 'Tunis' },
  { name: 'Sidi Bou Said', governorate: 'Tunis' },
  { name: 'Sidi Hassine', governorate: 'Tunis' },
  { name: 'Ariana Ville', governorate: 'Ariana' },
  { name: 'La Soukra', governorate: 'Ariana' },
  { name: 'Raoued', governorate: 'Ariana' },
  { name: 'Sidi Thabet', governorate: 'Ariana' },
  { name: 'Ettadhamen', governorate: 'Ariana' },
  { name: 'Ben Arous', governorate: 'Ben Arous' },
  { name: 'Radès', governorate: 'Ben Arous' },
  { name: 'Ezzahra', governorate: 'Ben Arous' },
  { name: 'Mégrine', governorate: 'Ben Arous' },
  { name: 'Hammam Lif', governorate: 'Ben Arous' },
  { name: 'El Mourouj', governorate: 'Ben Arous' },
  { name: 'Fouchana', governorate: 'Ben Arous' },
  { name: 'Mohamedia', governorate: 'Ben Arous' },
  { name: 'Manouba', governorate: 'Manouba' },
  { name: 'Den Den', governorate: 'Manouba' },
  { name: 'Douar Hicher', governorate: 'Manouba' },
  { name: 'Oued Ellil', governorate: 'Manouba' },
  { name: 'Tebourba', governorate: 'Manouba' },
  { name: 'Djedeida', governorate: 'Manouba' },
];
