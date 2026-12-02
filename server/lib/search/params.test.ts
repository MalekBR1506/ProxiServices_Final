import { describe, expect, it } from 'vitest';

import { checkQueryCombination, providersQuerySchema } from './params';

const parse = (params: Record<string, string>) => providersQuerySchema.safeParse(params);

describe('providersQuerySchema', () => {
  it('accepts valid input and converts numbers', () => {
    const result = parse({
      category: 'plumbing',
      q: 'fuite',
      lat: '36.75',
      lng: '10.22',
      radius: '5',
      sort: 'distance',
      page: '2',
    });
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ lat: 36.75, lng: 10.22, radius: 5, page: 2 });
  });

  it('accepts no parameter at all', () => {
    expect(parse({}).success).toBe(true);
  });

  it('refuses lat=abc', () => {
    const result = parse({ lat: 'abc' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['lat']);
  });

  it('refuses page=0', () => {
    expect(parse({ page: '0' }).success).toBe(false);
  });

  it('refuses an unknown sort', () => {
    expect(parse({ sort: 'cheapest' }).success).toBe(false);
  });

  it('ignores an empty q', () => {
    const result = parse({ q: '   ' });
    expect(result.success).toBe(true);
    expect(result.data?.q).toBe('');
  });
});

describe('checkQueryCombination', () => {
  const check = (params: Record<string, string>) => {
    const parsed = providersQuerySchema.parse(params);
    return checkQueryCombination(parsed);
  };

  it('is fine with a full point, radius and sort=distance', () => {
    expect(check({ lat: '36.75', lng: '10.22', radius: '5', sort: 'distance' })).toBeNull();
  });

  it('is fine with no point and no radius', () => {
    expect(check({ sort: 'rating' })).toBeNull();
  });

  it('refuses lat without lng', () => {
    expect(check({ lat: '36.75' })).toEqual({ lng: 'lat and lng must be sent together' });
  });

  it('refuses lng without lat', () => {
    expect(check({ lng: '10.22' })).toEqual({ lat: 'lat and lng must be sent together' });
  });

  it('refuses radius without a point', () => {
    expect(check({ radius: '5' })).toEqual({ radius: 'radius needs lat and lng' });
  });

  it('refuses sort=distance without a point', () => {
    expect(check({ sort: 'distance' })).toEqual({ sort: 'sort=distance needs lat and lng' });
  });
});
