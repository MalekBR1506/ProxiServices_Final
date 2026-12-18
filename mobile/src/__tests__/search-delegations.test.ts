import { DELEGATIONS } from '@/components/search/delegations';

import { delegations as serverDelegations } from '../../../server/prisma/data/delegations';

// The delegation filter must send the exact names the server knows (server/prisma/data/delegations.ts).
describe('DELEGATIONS', () => {
  it('has the same names and governorates as the server list', () => {
    expect(serverDelegations).toHaveLength(27);
    expect([...DELEGATIONS]).toEqual(
      serverDelegations.map(({ name, governorate }) => ({ name, governorate })),
    );
  });
});
