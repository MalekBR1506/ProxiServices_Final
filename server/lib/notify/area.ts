import { delegations } from '../../prisma/data/delegations';

// The area of a booking for an email: the delegation and its governorate, found in the address that
// the client typed. The address itself is never put in an email (a stranger who reads it would know
// where the client lives), only a place that the provider can judge ("La Marsa, Tunis").

export type Area = { delegation: string; governorate: string };

// Lower case, no accent, no punctuation: "Radès", "rades" and "RADES." are the same word.
function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// The longest names first, so "Ariana Ville" wins over "Ariana", and "Ben Arous" over "Arous".
const SORTED = [...delegations]
  .map((delegation) => ({ ...delegation, key: normalise(delegation.name) }))
  .sort((a, b) => b.key.length - a.key.length);

// null when the address names no delegation of the list (then the email says nothing about the area).
export function areaOfAddress(address: string): Area | null {
  const text = ` ${normalise(address)} `;
  const found = SORTED.find((delegation) => text.includes(` ${delegation.key} `));
  return found ? { delegation: found.name, governorate: found.governorate } : null;
}
