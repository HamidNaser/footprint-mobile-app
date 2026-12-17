import { yearView, buildPlacesTree, visibleRows, pruneOpenKeys } from '../placesTree';

const fx = require('./fixtures/placesRegionsFixture');

const BUTTONS = ['everyone', 'family', 'friends'];
const tree = (places, button = 'everyone', search = '') => buildPlacesTree(places, { button, search });
const find = (nodes, name) => {
  for (const n of nodes) {
    if (n.kind === 'group' && n.name === name) return n;
    if (n.kind === 'place' && n.place.name === name) return n;
    if (n.kind === 'group') {
      const f = find(n.children, name);
      if (f) return f;
    }
  }
  return null;
};
const placeIds = (nodes) =>
  nodes.flatMap((n) => (n.kind === 'place' ? [n.place.id] : placeIds(n.children))).sort();

describe('yearView', () => {
  const colosseum2019 = fx.prototypePlaces[0].years[1];

  it('shows the viewer and everyone under Everyone', () => {
    const v = yearView(colosseum2019, 'everyone');
    expect(v.count).toBe(fx.expectedColosseum2019.everyone);
    expect(v.faces).toHaveLength(3);
    expect(v.year).toBe(2019);
  });
  it('Family shows the viewer and family; Friends the viewer and friends', () => {
    expect(yearView(colosseum2019, 'family').count).toBe(fx.expectedColosseum2019.family);
    expect(yearView(colosseum2019, 'friends').count).toBe(fx.expectedColosseum2019.friends);
    expect(yearView(colosseum2019, 'friends').faces).toEqual([
      'https://example.test/avatars/me.jpg',
      'https://example.test/avatars/omar.jpg',
    ]);
  });
  it('puts the viewer first even when they are not first in the server order', () => {
    const y = {
      year: 2000,
      people: [
        { userId: 'a', avatar: 'a.jpg', relations: ['family'], memoryCount: 1 },
        { userId: 'me', avatar: 'me.jpg', relations: ['self'], memoryCount: 2 },
      ],
    };
    expect(yearView(y, 'everyone').faces).toEqual(['me.jpg', 'a.jpg']);
  });
  it('counts a person who is family and a friend under all three', () => {
    const y = fx.prototypePlaces[2].years[0];
    BUTTONS.forEach((b) => expect(yearView(y, b).count).toBe(11));
  });
  it('omits null avatars from faces and adds nothing for a relative without an account', () => {
    const y = fx.prototypePlaces[5].years[0];
    const v = yearView(y, 'everyone');
    expect(v.faces).not.toContain(null);
    expect(v.faces).toHaveLength(3);
    expect(v.count).toBe(16);
  });
  it('returns null when nobody is shown', () => {
    const y = { year: 2021, people: [{ userId: 'o', avatar: 'o.jpg', relations: ['friend'], memoryCount: 5 }] };
    expect(yearView(y, 'family')).toBeNull();
    expect(yearView(y, 'friends').count).toBe(5);
  });
});

describe('buildPlacesTree: prototype', () => {
  it.each(BUTTONS)('country totals and order under %s', (b) => {
    const t = tree(fx.prototypePlaces, b);
    const totals = Object.fromEntries(t.children.map((c) => [c.name, c.count]));
    expect(totals).toEqual(fx.expectedCountryTotals[b]);
    const expectedOrder = Object.entries(fx.expectedCountryTotals[b])
      .filter(([n]) => n !== 'No location')
      .sort((a, c) => c[1] - a[1] || a[0].localeCompare(c[0]))
      .map(([n]) => n);
    expect(t.children.map((c) => c.name)).toEqual([...expectedOrder, 'No location']);
  });
  it('has four top headings, level 0, with keys', () => {
    const t = tree(fx.prototypePlaces);
    expect(t.children.map((c) => c.name)).toEqual(['United States', 'Italy', 'Jordan', 'No location']);
    expect(t.children.map((c) => c.key)).toEqual(['c:US', 'c:IT', 'c:JO', 'none']);
    expect(t.children.every((c) => c.kind === 'group' && c.level === 0)).toBe(true);
  });
  it('Colosseum 2019 is 14 / 10 / 9 and year rows are 14 and 7', () => {
    BUTTONS.forEach((b) => {
      const c = find(tree(fx.prototypePlaces, b).children, 'Colosseum');
      expect(c.years.find((y) => y.year === 2019).count).toBe(fx.expectedColosseum2019[b]);
    });
    const c = find(tree(fx.prototypePlaces).children, 'Colosseum');
    expect(c.years.map((y) => y.count)).toEqual([7, 14]);
    expect(c.key).toBe('p:p-colosseum');
    expect(c.count).toBe(21);
  });
  it('Rome is 26 with Lazio and Italy including it; keys carry the parent path', () => {
    const t = tree(fx.prototypePlaces);
    const rome = find(t.children, 'Rome');
    expect(rome.count).toBe(fx.expectedRomeEveryone);
    expect(rome.key).toBe('c:IT/r:Lazio/t:Rome');
    expect(rome.level).toBe(2);
    expect(find(t.children, 'Lazio').count).toBe(26);
    expect(find(t.children, 'Lazio').level).toBe(1);
    expect(find(t.children, 'Italy').count).toBe(37);
  });
  it('puts Amman directly under Jordan with no region level', () => {
    const jordan = find(tree(fx.prototypePlaces).children, 'Jordan');
    expect(jordan.children).toHaveLength(1);
    expect(jordan.children[0]).toMatchObject({ kind: 'group', name: 'Amman', key: 'c:JO/t:Amman', level: 1 });
  });
  it('puts Lake cabin (no country, no status) under No location, last, listed under every button', () => {
    BUTTONS.forEach((b) => {
      const t = tree(fx.prototypePlaces, b);
      const other = t.children[t.children.length - 1];
      expect(other.key).toBe('none');
      expect(other.children[0].place.name).toBe('Lake cabin');
      expect(other.children[0].count).toBe(fx.expectedCountryTotals[b]['No location']);
    });
  });
  it('keeps the same set of places across buttons (FR-013)', () => {
    const ids = BUTTONS.map((b) => placeIds(tree(fx.prototypePlaces, b).children));
    expect(ids[1]).toEqual(ids[0]);
    expect(ids[2]).toEqual(ids[0]);
    expect(ids[0]).toHaveLength(fx.prototypePlaces.length);
  });
  const person = (n) => [{ userId: 'u', avatar: null, relations: ['self'], memoryCount: n }];
  const placeWith = (id, name, geography, n) => ({
    ...fx.prototypePlaces[0],
    id,
    name,
    geography,
    years: [{ year: 2000, people: person(n) }],
  });
  it('orders a place directly under a country among its sub-headings by count', () => {
    const direct = placeWith('p-direct', 'Direct', { countryCode: 'IT', country: 'Italy', region: null, city: null }, 20);
    const italy = find(tree([...fx.prototypePlaces, direct]).children, 'Italy');
    expect(italy.children.map((c) => (c.kind === 'place' ? c.place.name : c.name))).toEqual(['Lazio', 'Direct', 'Tuscany']);
  });
  it('orders a no-city place among the cities of its region by count', () => {
    const geo = (city) => ({ countryCode: 'XX', country: 'Xland', region: 'Reg', city });
    const t = tree([
      placeWith('a', 'A', geo('Big'), 30),
      placeWith('b', 'B', geo('Small'), 10),
      placeWith('c', 'Nocity', geo(null), 20),
    ]);
    const reg = find(t.children, 'Reg');
    expect(reg.children.map((c) => (c.kind === 'place' ? c.place.name : c.name))).toEqual(['Big', 'Nocity', 'Small']);
  });
  it('keeps the two tail headings last even when they have the largest counts', () => {
    const t = tree([
      ...fx.prototypePlaces,
      placeWith('p-big-none', 'Big none', null, 100),
      { ...placeWith('p-big-pending', 'Big pending', null, 200), status: 'pending' },
    ]);
    const names = t.children.map((c) => c.name);
    expect(names.slice(-2)).toEqual(['Still being placed', 'No location']);
    expect(t.children[0].count).toBeLessThan(t.children[names.length - 1].count);
  });
  it('search "col" keeps only Colosseum, Rome = 21', () => {
    const t = tree(fx.prototypePlaces, 'everyone', '  COL ');
    expect(t.children).toHaveLength(1);
    expect(t.children[0].name).toBe('Italy');
    expect(t.children[0].count).toBe(21);
    expect(find(t.children, 'Rome').count).toBe(21);
    expect(placeIds(t.children)).toEqual(['p-colosseum']);
  });
  it('search matches a subtitle', () => {
    expect(placeIds(tree(fx.prototypePlaces, 'everyone', 'overland').children)).toEqual(['p-oak-park']);
  });
  it('a search that matches nothing gives an empty tree', () => {
    expect(tree(fx.prototypePlaces, 'everyone', 'zzz').children).toEqual([]);
  });
  it('whitespace-only search is no search', () => {
    expect(placeIds(tree(fx.prototypePlaces, 'everyone', '   ').children)).toHaveLength(8);
  });
});

describe('buildPlacesTree: edge cases', () => {
  const north = (b) => find(tree(fx.edgePlaces, b).children, 'North');
  it.each(BUTTONS)('orders Flipland cities under %s', (b) => {
    expect(north(b).children.map((c) => [c.name, c.count])).toEqual(fx.expectedEdge.flipCityOrder[b]);
  });
  it('orders a tie by name', () => {
    const mid = find(tree(fx.edgePlaces).children, 'Tiecity');
    expect(mid.children.map((p) => p.place.name)).toEqual(fx.expectedEdge.tiePlaceOrder);
  });
  it('seats a no-city place under its region', () => {
    const e = fx.expectedEdge.noCity;
    const region = find(tree(fx.edgePlaces).children, e.region);
    expect(region.children).toHaveLength(1);
    expect(region.children[0]).toMatchObject({ kind: 'place', count: e.everyone });
    expect(region.children[0].place.name).toBe(e.place);
  });
  it('drops the friend-only year under Family only', () => {
    const e = fx.expectedEdge.friendOnlyYear;
    const years = (b) => find(tree(fx.edgePlaces, b).children, e.place).years.map((y) => y.year);
    expect(years('everyone')).toEqual(e.everyoneYears);
    expect(years('family')).toEqual(e.familyYears);
    expect(years('friends')).toEqual(e.friendsYears);
  });
  it('keeps the two Springfields apart', () => {
    const e = fx.expectedEdge.springfield;
    const country = find(tree(fx.edgePlaces).children, e.country);
    expect(country.children.map((r) => r.name).sort()).toEqual(e.regions);
    const keys = country.children.flatMap((r) => r.children.map((c) => c.key));
    expect(new Set(keys).size).toBe(2);
    expect(keys).toContain('c:TW/r:Ohio/t:Springfield');
    expect(keys).toContain('c:TW/r:Illinois/t:Springfield');
  });
  it('leaves the null avatar out of faces', () => {
    const p = find(tree(fx.edgePlaces).children, fx.expectedEdge.nullAvatarPerson.place);
    expect(p.years[0].faces).toHaveLength(1);
    expect(p.years[0].faces).not.toContain(null);
    expect(p.count).toBe(5);
  });
  it('keys on the country name when there is no code, as a separate heading', () => {
    const mk = (id, code) => ({
      ...fx.prototypePlaces[0],
      id,
      name: id,
      geography: { countryCode: code, country: 'Italy', region: null, city: null },
    });
    const t = tree([mk('a', 'IT'), mk('b', null)]);
    expect(t.children.map((c) => c.key).sort()).toEqual(['c:IT', 'c:Italy']);
  });
});

describe('buildPlacesTree: still being placed and no location', () => {
  const mk = (id, status, geography = null, n = 1) => ({
    ...fx.prototypePlaces[0],
    id,
    name: id,
    status,
    geography,
    years: [{ year: 2000, people: [{ userId: 'u', avatar: 'u.jpg', relations: ['self'], memoryCount: n }] }],
  });
  const italy = { countryCode: 'IT', country: 'Italy', region: null, city: null };
  const heads = (t) => t.children.map((c) => [c.key, c.name]);

  it('lists pending under "Still being placed" and none under "No location", after the countries', () => {
    const t = tree([mk('a', 'named', italy), mk('b', 'none'), mk('c', 'pending')]);
    expect(heads(t)).toEqual([['c:IT', 'Italy'], ['pending', 'Still being placed'], ['none', 'No location']]);
    expect(placeIds([find(t.children, 'Still being placed')])).toEqual(['c']);
    expect(placeIds([find(t.children, 'No location')])).toEqual(['b']);
    expect(t.children.every((c) => c.level === 0)).toBe(true);
  });
  it('shows a heading only when it holds a place', () => {
    expect(heads(tree([mk('a', 'named', italy)]))).toEqual([['c:IT', 'Italy']]);
    expect(heads(tree([mk('c', 'pending')]))).toEqual([['pending', 'Still being placed']]);
    expect(heads(tree([mk('b', 'none')]))).toEqual([['none', 'No location']]);
  });
  it('treats a place with no country and no status (older Hub) as No location', () => {
    expect(heads(tree([mk('a', null), mk('b', undefined)]))).toEqual([['none', 'No location']]);
  });
  it('lets the country win when a pending or none place has one', () => {
    const t = tree([mk('a', 'pending', italy), mk('b', 'none', italy)]);
    expect(heads(t)).toEqual([['c:IT', 'Italy']]);
    expect(placeIds(t.children)).toEqual(['a', 'b']);
  });
  it('keeps each place card and years panel, and the filter never moves a place between headings', () => {
    const p = mk('c', 'pending');
    p.years = [{ year: 2001, people: [
      { userId: 'me', avatar: 'me.jpg', relations: ['self'], memoryCount: 2 },
      { userId: 'f', avatar: 'f.jpg', relations: ['family'], memoryCount: 3 },
    ] }];
    BUTTONS.forEach((b) => {
      const t = tree([p, mk('b', 'none')], b);
      expect(heads(t).map((h) => h[0])).toEqual(['pending', 'none']);
      expect(t.children[0].children[0].years[0]).toMatchObject({ year: 2001 });
    });
    expect(tree([p], 'everyone').children[0].children[0].years[0]).toMatchObject({ count: 5, faces: ['me.jpg', 'f.jpg'] });
    expect(tree([p], 'family').children[0].children[0].years[0].count).toBe(5);
    expect(tree([p], 'friends').children[0].children[0].years[0].count).toBe(2);
  });
  it('never produces "Other Locations"', () => {
    expect(JSON.stringify(tree(fx.prototypePlaces))).not.toContain('Other Locations');
  });
});

describe('visibleRows', () => {
  const t = () => tree(fx.prototypePlaces);
  const keyDepth = (rows) => rows.map((r) => [r.key, r.depth]);

  it('shows only the four top headings when nothing is open', () => {
    expect(keyDepth(visibleRows(t(), new Set()))).toEqual([
      ['c:US', 0], ['c:IT', 0], ['c:JO', 0], ['none', 0],
    ]);
  });
  it('opens down a path, leaving siblings closed, with depths', () => {
    const open = new Set(['c:IT', 'c:IT/r:Lazio', 'c:IT/r:Lazio/t:Rome']);
    expect(keyDepth(visibleRows(t(), open))).toEqual([
      ['c:US', 0],
      ['c:IT', 0],
      ['c:IT/r:Lazio', 1],
      ['c:IT/r:Lazio/t:Rome', 2],
      ['p:p-colosseum', 3],
      ['p:p-trastevere', 3],
      ['c:IT/r:Tuscany', 1],
      ['c:JO', 0],
      ['none', 0],
    ]);
  });
  it('carries the node and its kind on each row', () => {
    const rows = visibleRows(t(), new Set(['c:IT', 'c:IT/r:Lazio', 'c:IT/r:Lazio/t:Rome']));
    const place = rows.find((r) => r.key === 'p:p-colosseum');
    expect(place.kind).toBe('place');
    expect(place.node.place.name).toBe('Colosseum');
    expect(rows[1].kind).toBe('group');
    expect(rows[1].node.name).toBe('Italy');
  });
  it('hides everything beneath a closed heading even if its descendants stay open', () => {
    const open = new Set(['c:IT/r:Lazio', 'c:IT/r:Lazio/t:Rome']);
    expect(visibleRows(t(), open).map((r) => r.key)).toEqual(['c:US', 'c:IT', 'c:JO', 'none']);
  });
  it('opens every group while searching, without touching openKeys', () => {
    const tr = tree(fx.prototypePlaces, 'everyone', 'col');
    const open = new Set();
    expect(keyDepth(visibleRows(tr, open, { searching: true }))).toEqual([
      ['c:IT', 0], ['c:IT/r:Lazio', 1], ['c:IT/r:Lazio/t:Rome', 2], ['p:p-colosseum', 3],
    ]);
    expect(open.size).toBe(0);
  });
  it('does not mutate tree nodes', () => {
    const tr = t();
    visibleRows(tr, new Set(['c:IT']));
    expect(tr.children[1].depth).toBeUndefined();
  });
});

describe('pruneOpenKeys', () => {
  it('drops a key no longer in the tree and keeps the rest', () => {
    const open = new Set(['c:IT', 'c:IT/r:Lazio', 'c:GONE']);
    const pruned = pruneOpenKeys(open, tree(fx.prototypePlaces));
    expect([...pruned].sort()).toEqual(['c:IT', 'c:IT/r:Lazio']);
    expect(pruned).not.toBe(open);
  });
  it('returns the same Set when nothing was dropped', () => {
    const open = new Set(['c:IT']);
    expect(pruneOpenKeys(open, tree(fx.prototypePlaces))).toBe(open);
  });
  it('drops keys that only exist when the tree was filtered', () => {
    const open = new Set(['c:US', 'c:IT']);
    const pruned = pruneOpenKeys(open, tree(fx.prototypePlaces, 'everyone', 'col'));
    expect([...pruned]).toEqual(['c:IT']);
  });
});

describe('country headings keep countryCode (064)', () => {
  const geoPlace = (id, geography, extra = {}) => ({ id, name: id, years: [], geography, ...extra });
  const walkGroups = (nodes) =>
    nodes.flatMap((n) => (n.kind === 'group' ? [n, ...walkGroups(n.children)] : []));

  it('gives every country heading its countryCode', () => {
    const tr = tree(fx.prototypePlaces);
    const countries = tr.children.filter((g) => !g.isTail);
    expect(countries.length).toBeGreaterThan(0);
    for (const c of countries) {
      expect(c.countryCode).toBe(c.key.slice(2));
    }
    expect(find(tr.children, 'Italy').countryCode).toBe('IT');
  });
  it('keeps the code of a country keyed by code, across several places', () => {
    const tr = tree([
      geoPlace('a', { country: 'Atlantis', countryCode: 'AT' }),
      geoPlace('b', { country: 'Atlantis', countryCode: 'AT' }),
    ]);
    expect(tr.children).toHaveLength(1);
    expect(tr.children[0].key).toBe('c:AT');
    expect(tr.children[0].countryCode).toBe('AT');
  });
  it('has no code when none of its places carry one', () => {
    const tr = tree([geoPlace('a', { country: 'Atlantis' })]);
    expect(tr.children[0].countryCode).toBeFalsy();
  });
  it('gives state, city and tail headings no countryCode', () => {
    const tr = tree([
      ...fx.prototypePlaces,
      geoPlace('pend', null, { status: 'pending' }),
      geoPlace('nolo', null, { status: 'none' }),
    ]);
    const tails = tr.children.filter((g) => g.isTail);
    expect(tails.map((g) => g.key)).toEqual(['pending', 'none']);
    const nested = tr.children.flatMap((g) => (g.isTail ? [g] : walkGroups(g.children)));
    expect(nested.length).toBeGreaterThan(2);
    for (const g of nested) expect(g.countryCode).toBeFalsy();
  });
  it('leaves keys, order and counts as before', () => {
    const tr = tree(fx.prototypePlaces);
    expect(tr.children.map((g) => g.key)).toEqual(['c:US', 'c:IT', 'c:JO', 'none']);
  });
});
