import { DELEGATIONS, delegationCentre, isDelegation } from '@/lib/delegations';

// The mobile list is a copy of server/prisma/data/delegations.ts (names, governorates and the coordinates of the centre). The
// server accepts only these spellings, so the two lists must not drift apart.
describe('delegations', () => {
  // Read from mobile/, where `npm test` runs. No @types/node is declared here, so fs is typed by hand.
  const fs = jest.requireActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('fs');
  const serverFile = fs.readFileSync('../server/prisma/data/delegations.ts', 'utf8');
  const serverList = [
    ...serverFile.matchAll(
      /name:\s*'([^']+)',\s*governorate:\s*'([^']+)',\s*latitude:\s*(-?[\d.]+),\s*longitude:\s*(-?[\d.]+)/g,
    ),
  ].map((match) => ({
    name: match[1],
    governorate: match[2],
    latitude: Number(match[3]),
    longitude: Number(match[4]),
  }));

  it('reads the server file', () => {
    expect(serverList.length).toBeGreaterThan(0);
  });

  it('has the same delegations as the server, in the same order', () => {
    expect(DELEGATIONS.map((delegation) => ({ ...delegation }))).toEqual(serverList);
  });

  it('has 27 different names', () => {
    expect(DELEGATIONS).toHaveLength(27);
    expect(new Set(DELEGATIONS.map((delegation) => delegation.name)).size).toBe(27);
  });

  it('has the coordinates of the centre, inside Greater Tunis', () => {
    for (const delegation of DELEGATIONS) {
      expect(delegation.latitude).toBeGreaterThan(36.5);
      expect(delegation.latitude).toBeLessThan(37.2);
      expect(delegation.longitude).toBeGreaterThan(9.7);
      expect(delegation.longitude).toBeLessThan(10.6);
    }
  });

  it('gives the centre of a delegation', () => {
    expect(delegationCentre('La Marsa')).toEqual({
      latitude: serverList.find((d) => d.name === 'La Marsa')?.latitude,
      longitude: serverList.find((d) => d.name === 'La Marsa')?.longitude,
    });
    expect(delegationCentre('Sfax')).toBeNull();
  });

  it('knows its names', () => {
    expect(isDelegation('La Marsa')).toBe(true);
    expect(isDelegation('Sfax')).toBe(false);
    expect(isDelegation('')).toBe(false);
  });
});
