import { DELEGATIONS, isDelegation } from '@/lib/delegations';

// The mobile list is a copy of server/prisma/data/delegations.ts (names and governorates only). The
// server accepts only these spellings, so the two lists must not drift apart.
describe('delegations', () => {
  // Read from mobile/, where `npm test` runs. No @types/node is declared here, so fs is typed by hand.
  const fs = jest.requireActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('fs');
  const serverFile = fs.readFileSync('../server/prisma/data/delegations.ts', 'utf8');
  const serverList = [...serverFile.matchAll(/name:\s*'([^']+)',\s*governorate:\s*'([^']+)'/g)].map(
    (match) => ({ name: match[1], governorate: match[2] }),
  );

  it('reads the server file', () => {
    expect(serverList.length).toBeGreaterThan(0);
  });

  it('has the same delegations as the server, in the same order', () => {
    expect(DELEGATIONS.map(({ name, governorate }) => ({ name, governorate }))).toEqual(serverList);
  });

  it('has 27 different names', () => {
    expect(DELEGATIONS).toHaveLength(27);
    expect(new Set(DELEGATIONS.map((delegation) => delegation.name)).size).toBe(27);
  });

  it('has no coordinates', () => {
    for (const delegation of DELEGATIONS) {
      expect(Object.keys(delegation).sort()).toEqual(['governorate', 'name']);
    }
  });

  it('knows its names', () => {
    expect(isDelegation('La Marsa')).toBe(true);
    expect(isDelegation('Sfax')).toBe(false);
    expect(isDelegation('')).toBe(false);
  });
});
