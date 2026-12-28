import {
  MAX_CHOSEN, optionIds, optionPeople, memoryAuthors, filterTags, showButtonText, toggleChosen,
} from '../filterModel';

const ids = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const lists = { self: 'me', family: ['f1', 'f2'], friends: ['f2', 'x1', 'x2'], past: ['p1'] };

describe('optionIds (uncapped)', () => {
  it('everyone = self, family, friends, then past, once each', () => {
    expect(optionIds(lists, 'everyone', null)).toEqual(['me', 'f1', 'f2', 'x1', 'x2', 'p1']);
  });
  it('family and friends (friends not also family)', () => {
    expect(optionIds(lists, 'family', null)).toEqual(['f1', 'f2']);
    expect(optionIds(lists, 'friends', null)).toEqual(['x1', 'x2']);
  });
  it('favorites = favourites within family and friends', () => {
    expect(optionIds(lists, 'favorites', ['x2', 'p1', 'zz', 'f1'])).toEqual(['f1', 'x2']);
  });
  it('favorites with favourites unknown is null', () => {
    expect(optionIds(lists, 'favorites', null)).toBeNull();
  });
  it('no connections is null', () => {
    expect(optionIds(null, 'everyone', null)).toBeNull();
  });
});

describe('optionPeople (as the book gives)', () => {
  it('caps at 50 and puts past outside the cap for everyone', () => {
    const big = { self: 'me', family: ids('a', 60), friends: [], past: ['p1'] };
    const everyone = optionPeople(big, 'everyone', null);
    expect(everyone).toHaveLength(51);
    expect(everyone[50]).toBe('p1');
    expect(optionPeople(big, 'family', null)).toHaveLength(50);
  });
});

describe('memoryAuthors', () => {
  it('nobody chosen: the option people', () => {
    expect(memoryAuthors({ lists, option: 'family', chosen: [], favourites: null })).toEqual(['f1', 'f2']);
  });
  it('chosen within the option, self excluded', () => {
    expect(memoryAuthors({ lists, option: 'everyone', chosen: ['me', 'x1', 'f1'], favourites: null }))
      .toEqual(['x1', 'f1']);
  });
  it('chosen outside the option drop out; empty when none remain', () => {
    expect(memoryAuthors({ lists, option: 'family', chosen: ['x1'], favourites: null })).toEqual([]);
  });
  it('keeps a chosen person past the first 50', () => {
    const big = { self: 'me', family: ids('a', 60), friends: [], past: [] };
    expect(memoryAuthors({ lists: big, option: 'family', chosen: ['a55'], favourites: null })).toEqual(['a55']);
  });
  it('unknown option set yields null (caller waits or fails closed)', () => {
    expect(memoryAuthors({ lists, option: 'favorites', chosen: ['x1'], favourites: null })).toBeNull();
  });
});

describe('filterTags', () => {
  const names = { a: 'Ann', b: 'Bo', c: 'Cy' };
  it('no option tag for Everyone; no tags when nothing is on', () => {
    expect(filterTags({ option: 'everyone', chosen: [], names })).toEqual([]);
  });
  it('option tag', () => {
    expect(filterTags({ option: 'family', chosen: [], names })).toEqual([{ kind: 'option', label: 'Family' }]);
  });
  it('one or two names joined by ", "', () => {
    expect(filterTags({ option: 'everyone', chosen: ['a'], names })).toEqual([{ kind: 'people', label: 'Ann' }]);
    expect(filterTags({ option: 'friends', chosen: ['a', 'b'], names })).toEqual([
      { kind: 'option', label: 'Friends' }, { kind: 'people', label: 'Ann, Bo' },
    ]);
  });
  it('N people from three', () => {
    expect(filterTags({ option: 'everyone', chosen: ['a', 'b', 'c'], names })).toEqual([{ kind: 'people', label: '3 people' }]);
  });
  it('an unnamed person falls back to Unknown', () => {
    expect(filterTags({ option: 'everyone', chosen: ['q'], names })[0].label).toBe('Unknown');
  });
});

describe('showButtonText', () => {
  it('reads by count', () => {
    expect(showButtonText(0)).toBe('Show everyone');
    expect(showButtonText(1)).toBe('Show 1 person');
    expect(showButtonText(7)).toBe('Show 7 people');
  });
});

describe('toggleChosen', () => {
  it('adds and removes', () => {
    expect(toggleChosen(['a'], 'b')).toEqual({ chosen: ['a', 'b'], limitReached: false });
    expect(toggleChosen(['a', 'b'], 'a')).toEqual({ chosen: ['b'], limitReached: false });
  });
  it('refuses a 51st and says so; still allows removing at 50', () => {
    const fifty = ids('p', MAX_CHOSEN);
    expect(toggleChosen(fifty, 'extra')).toEqual({ chosen: fifty, limitReached: true });
    expect(toggleChosen(fifty, 'p0').chosen).toHaveLength(49);
  });
});
