// The 24 governorates of Tunisia, in French, as the app writes them (same names as Rania's GOVERNORATES
// `nameFr`). TODO: switch to GOVERNORATES from lib/geo (Rania's helper) once #124 is merged into develop,
// and delete this list.
export const NEED_GOVERNORATES = [
  'Tunis',
  'Ariana',
  'Ben Arous',
  'Manouba',
  'Nabeul',
  'Zaghouan',
  'Bizerte',
  'Béja',
  'Jendouba',
  'Le Kef',
  'Siliana',
  'Sousse',
  'Monastir',
  'Mahdia',
  'Sfax',
  'Kairouan',
  'Kasserine',
  'Sidi Bouzid',
  'Gabès',
  'Médenine',
  'Tataouine',
  'Gafsa',
  'Tozeur',
  'Kébili',
] as const;

export type NeedGovernorate = (typeof NEED_GOVERNORATES)[number];
