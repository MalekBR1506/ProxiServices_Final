import { MAX_RECENT, addRecent, cleanSearch, parseRecent } from '@/components/search/recent';

describe('addRecent', () => {
  it('puts the newest search first', () => {
    expect(addRecent(['plombier'], 'électricien')).toEqual(['électricien', 'plombier']);
  });

  it('trims the text and ignores an empty one', () => {
    expect(addRecent([], '  fuite  ')).toEqual(['fuite']);
    expect(addRecent(['a'], '   ')).toEqual(['a']);
  });

  it('moves a repeated search to the top, whatever its case, with the new spelling', () => {
    expect(addRecent(['b', 'Plombier', 'c'], ' plombier ')).toEqual(['plombier', 'b', 'c']);
  });

  it('keeps only the 5 newest', () => {
    let list: string[] = [];
    for (const text of ['1', '2', '3', '4', '5', '6', '7']) list = addRecent(list, text);
    expect(list).toEqual(['7', '6', '5', '4', '3']);
    expect(list).toHaveLength(MAX_RECENT);
  });

  it('cuts a very long search at 100 characters', () => {
    expect(cleanSearch('a'.repeat(150))).toHaveLength(100);
  });

  it('does not change the list it is given', () => {
    const list = ['a'];
    addRecent(list, 'b');
    expect(list).toEqual(['a']);
  });
});

describe('parseRecent', () => {
  it('reads a saved list', () => {
    expect(parseRecent(JSON.stringify(['b', 'a']))).toEqual(['b', 'a']);
  });

  it('is empty when nothing is saved or the data is damaged', () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent('not json')).toEqual([]);
    expect(parseRecent('{"a":1}')).toEqual([]);
    expect(parseRecent('"text"')).toEqual([]);
  });

  it('drops what is not text, duplicates, empty items and the extra ones', () => {
    const raw = JSON.stringify([1, 'a', null, 'A', ' ', 'b', 'c', 'd', 'e', 'f']);
    expect(parseRecent(raw)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});
