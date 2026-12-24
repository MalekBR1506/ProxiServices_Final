import {
  countLabel,
  governoratesLabel,
  needSpoken,
  needsView,
  openGroupCount,
  sortGroups,
  statusLook,
  type NeedGroup,
} from '@/lib/needs';

const NOW = new Date(2026, 11, 22, 14, 0, 0);

function group(overrides: Partial<NeedGroup> = {}): NeedGroup {
  return {
    keyword: 'plombier',
    samples: ['je cherche un plombier'],
    count: 3,
    openCount: 3,
    status: 'OPEN',
    governorates: [{ name: 'Tunis', count: 2 }],
    lastAskedAt: new Date(2026, 11, 22, 13, 0, 0).toISOString(),
    ...overrides,
  };
}

describe('needsView (the four states of the screen)', () => {
  it('is loading while the first request runs', () => {
    expect(needsView('loading', [])).toBe('loading');
  });
  it('is error when the first request failed', () => {
    expect(needsView('error', [])).toBe('error');
  });
  it('is empty when the answer has no group', () => {
    expect(needsView('ready', [])).toBe('empty');
  });
  it('is data when there is at least one group', () => {
    expect(needsView('ready', [group()])).toBe('data');
  });
});

describe('sortGroups', () => {
  it('puts the pending groups first, the most asked first', () => {
    const covered = group({ keyword: 'a', status: 'COVERED', openCount: 0, count: 9 });
    const few = group({ keyword: 'b', openCount: 1, count: 1 });
    const many = group({ keyword: 'c', openCount: 5, count: 5 });
    expect(sortGroups([covered, few, many]).map((g) => g.keyword)).toEqual(['c', 'b', 'a']);
  });
  it('does not change the array it receives', () => {
    const input = [group({ keyword: 'z', status: 'COVERED' }), group({ keyword: 'a' })];
    sortGroups(input);
    expect(input[0].keyword).toBe('z');
  });
  it('counts the pending groups', () => {
    expect(openGroupCount([group(), group({ status: 'COVERED' })])).toBe(1);
  });
});

describe('labels', () => {
  it('shows a word and an icon for each status', () => {
    expect(statusLook('OPEN')).toMatchObject({ variant: 'warning', icon: 'clock' });
    expect(statusLook('COVERED')).toMatchObject({ variant: 'good', icon: 'check-circle' });
    expect(statusLook('OPEN').label).not.toBe(statusLook('COVERED').label);
  });
  it('shows the count', () => {
    expect(countLabel(12)).toContain('12');
  });
  it('lists at most 3 governorates then the number of hidden ones', () => {
    const places = ['A', 'B', 'C', 'D', 'E'].map((name) => ({ name, count: 1 }));
    expect(governoratesLabel(places)).toBe('A (1), B (1), C (1) +2');
    expect(governoratesLabel(places.slice(0, 2))).toBe('A (1), B (1)');
  });
  it('says so when no governorate is known', () => {
    expect(governoratesLabel([])).not.toBe('');
  });
  it('reads one sentence with the keyword and the count', () => {
    const spoken = needSpoken(group(), NOW);
    expect(spoken).toContain('plombier');
    expect(spoken).toContain('3');
  });
});
