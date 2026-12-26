import {
  yearView,
  buildPlacesTree,
  visibleRows,
  pruneOpenKeys,
  firstPlacePath,
  contributorsOf,
  placePhotos,
  SORTS,
} from '../placesTree';
import { countryFlag } from '../countryFlag';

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

// ---------------------------------------------------------------------------------------------
// 077 T031: pictures per level, contributors, year rows, chip photo, search, sort (FR-003,
// FR-008 to FR-019, FR-026). Same cases as the web's T013, T019, T023 and T025.
// ---------------------------------------------------------------------------------------------

const pic = (kind, key, role, extra = {}) => ({
  kind,
  key,
  role,
  imageUrl: `https://cdn.test/${kind}/${key}/${role}.jpg`,
  thumbnailUrl: `https://cdn.test/${kind}/${key}/${role}-t.jpg`,
  creator: 'Someone',
  licenseName: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  sourceUrl: `https://commons.example.test/${key}`,
  ...extra,
});
const walkAll = (nodes) => nodes.flatMap((n) => (n.kind === 'group' ? [n, ...walkAll(n.children)] : [n]));
const names = (nodes) => nodes.map((c) => (c.kind === 'place' ? c.place.name : c.name));

describe('077 pictures per level', () => {
  const pictures = [
    pic('country', 'IT', 'banner'),
    pic('state', 'IT/Lazio', 'seal'),
    pic('state', 'IT/Lazio', 'banner'),
    pic('city', 'IT/Lazio/Rome', 'crop'),
    pic('city', 'IT/Lazio/Rome', 'banner'),
    // Lower-case key: compared without case (data-model: lower-case compare).
    pic('city', 'it/tuscany/florence', 'banner'),
    // A city with no state level: country/city.
    pic('city', 'JO/Amman', 'crop'),
  ];
  const t = () => buildPlacesTree(fx.prototypePlaces, { button: 'everyone', pictures });

  it('a country always has its round flag on the left, and its approved banner on the right', () => {
    const italy = find(t().children, 'Italy');
    expect(italy.type).toBe('country');
    expect(italy.pictures.left).toEqual([{ type: 'flag', countryCode: 'IT', flag: countryFlag('IT') }]);
    expect(italy.pictures.right).toMatchObject({ type: 'picture', role: 'banner', url: pictures[0].imageUrl });
    expect(italy.pictures.right.picture).toEqual(pictures[0]);
  });
  it('a country with no approved banner shows the flag alone', () => {
    const us = find(t().children, 'United States');
    expect(us.pictures.left).toEqual([{ type: 'flag', countryCode: 'US', flag: countryFlag('US') }]);
    expect(us.pictures.right).toBeNull();
  });
  it('a state shows its seal on the left (then the drawing) and its banner on the right', () => {
    const lazio = find(t().children, 'Lazio');
    expect(lazio.type).toBe('state');
    expect(lazio.pictures.left).toEqual([
      { type: 'picture', role: 'seal', url: pictures[1].thumbnailUrl, picture: pictures[1] },
      { type: 'drawing', drawing: 'state' },
    ]);
    expect(lazio.pictures.right).toMatchObject({ type: 'picture', role: 'banner', url: pictures[2].imageUrl });
  });
  it('a state with nothing approved shows the state drawing and the plain tint (no right picture)', () => {
    const tuscany = find(t().children, 'Tuscany');
    expect(tuscany.pictures.left).toEqual([{ type: 'drawing', drawing: 'state' }]);
    expect(tuscany.pictures.right).toBeNull();
  });
  it('a city shows its crop on the left and its banner on the right', () => {
    const rome = find(t().children, 'Rome');
    expect(rome.type).toBe('city');
    expect(rome.pictures.left[0]).toMatchObject({ type: 'picture', role: 'crop', url: pictures[3].thumbnailUrl });
    expect(rome.pictures.left[1]).toEqual({ type: 'drawing', drawing: 'city' });
    expect(rome.pictures.right).toMatchObject({ type: 'picture', role: 'banner', url: pictures[4].imageUrl });
  });
  it('a city with only a banner shows a crop of the same photo on the left (FR-018a); keys compare without case', () => {
    const florence = find(t().children, 'Florence');
    expect(florence.pictures.left[0]).toMatchObject({ type: 'picture', role: 'banner', url: pictures[5].thumbnailUrl });
    expect(florence.pictures.left[1]).toEqual({ type: 'drawing', drawing: 'city' });
    expect(florence.pictures.right).toMatchObject({ role: 'banner', url: pictures[5].imageUrl });
  });
  it('a city with no state level is keyed country/city; a city with nothing approved shows the city drawing', () => {
    const amman = find(t().children, 'Amman');
    expect(amman.pictures.left[0]).toMatchObject({ role: 'crop', url: pictures[6].thumbnailUrl });
    expect(amman.pictures.right).toBeNull();
    const oakCity = find(t().children, 'Overland Park');
    expect(oakCity.pictures.left).toEqual([{ type: 'drawing', drawing: 'city' }]);
    expect(oakCity.pictures.right).toBeNull();
  });
  it('the two tail groups show a neutral drawing and no right picture', () => {
    const none = find(t().children, 'No location');
    expect(none.type).toBe('none');
    expect(none.pictures).toEqual({ left: [{ type: 'drawing', drawing: 'generic' }], right: null });
  });
  it('a country with no code (no flag possible) shows a neutral drawing, never a letter', () => {
    const tr = buildPlacesTree([{ ...fx.prototypePlaces[0], geography: { country: 'Atlantis' } }], { pictures });
    expect(tr.children[0].pictures.left).toEqual([{ type: 'drawing', drawing: 'generic' }]);
  });
  it('no level ever yields a letter: every left picture is a flag, an approved picture or a drawing', () => {
    const groups = walkAll(t().children).filter((n) => n.kind === 'group');
    for (const g of groups) {
      expect(g.pictures.left.length).toBeGreaterThan(0);
      for (const item of g.pictures.left) {
        expect(['flag', 'picture', 'drawing']).toContain(item.type);
        if (item.type === 'flag') expect(item.flag).toBeTruthy();
      }
      // The last left item never needs the network, so a failed picture always has a fallback.
      expect(['flag', 'drawing']).toContain(g.pictures.left[g.pictures.left.length - 1].type);
    }
  });
  it('works with no pictures at all', () => {
    const italy = find(tree(fx.prototypePlaces).children, 'Italy');
    expect(italy.pictures.right).toBeNull();
    expect(find(tree(fx.prototypePlaces).children, 'Rome').pictures.left).toEqual([{ type: 'drawing', drawing: 'city' }]);
  });
  it('a country reports its number of places and a state its number of cities', () => {
    const tr = t();
    expect(find(tr.children, 'Italy').placeCount).toBe(3);
    expect(find(tr.children, 'United States').placeCount).toBe(2);
    expect(find(tr.children, 'Jordan').placeCount).toBe(2);
    expect(find(tr.children, 'Lazio').cityCount).toBe(1);
    const twin = buildPlacesTree([
      ...fx.edgePlaces,
      { ...fx.edgePlaces[6], id: 'e-spring-oh-2', name: 'Ohio Park', geography: { countryCode: 'TW', country: 'Twinland', region: 'Ohio', city: 'Dayton' } },
      { ...fx.edgePlaces[6], id: 'e-ohio-direct', name: 'Ohio Lake', geography: { countryCode: 'TW', country: 'Twinland', region: 'Ohio', city: null } },
    ]);
    // Springfield and Dayton are cities; the place directly under Ohio is not.
    expect(find(twin.children, 'Ohio').cityCount).toBe(2);
    expect(find(twin.children, 'Twinland').placeCount).toBe(4);
  });
});

describe('077 contributorsOf', () => {
  const p = (years) => ({ id: 'x', name: 'X', years });
  const who = (userId, relations, memoryCount, extra = {}) => ({ userId, avatar: `${userId}.jpg`, name: userId.toUpperCase(), relations, memoryCount, ...extra });

  it('sums memoryCount across years by userId and ranks by count', () => {
    const c = contributorsOf(fx.prototypePlaces[0], 'everyone');
    expect(c.shown.map((x) => [x.userId, x.memoryCount])).toEqual([
      ['user:me', 9], ['user:sami', 8], ['user:omar', 4],
    ]);
    expect(c.total).toBe(3);
  });
  it('excludes relatives with 0 memories (FR-008)', () => {
    const c = contributorsOf(fx.prototypePlaces[5], 'everyone');
    expect(c.shown.map((x) => x.userId)).not.toContain('member:r1');
    expect(c.total).toBe(3);
  });
  it('shows the first four and reports the total of distinct people', () => {
    const c = contributorsOf(p([
      { year: 2020, people: [who('a', ['friend'], 1), who('b', ['friend'], 9), who('c', ['family'], 3)] },
      { year: 2021, people: [who('a', ['friend'], 9), who('d', ['self'], 2), who('e', ['friend'], 5), who('f', ['friend'], 4)] },
    ]), 'everyone');
    expect(c.shown.map((x) => x.userId)).toEqual(['a', 'b', 'e', 'f']);
    expect(c.shown[0].memoryCount).toBe(10);
    expect(c.total).toBe(6);
    expect(c.people).toHaveLength(6);
  });
  it('counts a person with many memories once', () => {
    const c = contributorsOf(p([
      { year: 2020, people: [who('a', ['self'], 40)] },
      { year: 2019, people: [who('a', ['self'], 60)] },
    ]), 'everyone');
    expect(c.total).toBe(1);
    expect(c.shown).toEqual([expect.objectContaining({ userId: 'a', memoryCount: 100, name: 'A', avatar: 'a.jpg' })]);
  });
  it('Family is the viewer and family; Friends the viewer and friends', () => {
    expect(contributorsOf(fx.prototypePlaces[0], 'family').shown.map((x) => x.userId)).toEqual(['user:me', 'user:sami']);
    expect(contributorsOf(fx.prototypePlaces[0], 'friends').shown.map((x) => x.userId)).toEqual(['user:me', 'user:omar']);
  });
  it('a person who is family and a friend is counted once, under each chip', () => {
    ['everyone', 'family', 'friends'].forEach((b) => {
      const c = contributorsOf(fx.prototypePlaces[2], b);
      expect(c.total).toBe(2);
      expect(c.shown.map((x) => x.userId)).toEqual(['user:me', 'user:lina']);
    });
  });
  it('fails closed: a person with no known relation is not shown under Family or Friends', () => {
    const place = p([{ year: 2020, people: [who('me', ['self'], 1), who('q', [], 3)] }]);
    expect(contributorsOf(place, 'family').total).toBe(1);
    expect(contributorsOf(place, 'friends').total).toBe(1);
  });
  it('keeps a null name (no profile) without breaking', () => {
    const c = contributorsOf(p([{ year: 2020, people: [who('a', ['self'], 1, { name: null, avatar: null })] }]), 'everyone');
    expect(c.shown[0]).toMatchObject({ userId: 'a', name: null, avatar: null });
  });
  it('a place with nobody returns an empty list and 0', () => {
    expect(contributorsOf(p([]), 'everyone')).toEqual({ shown: [], total: 0, people: [] });
    expect(contributorsOf({ id: 'y' }, 'family')).toEqual({ shown: [], total: 0, people: [] });
  });
  it('every place node carries its contributors for the chip', () => {
    const c = find(tree(fx.prototypePlaces, 'friends').children, 'Colosseum');
    expect(c.contributors).toEqual(contributorsOf(fx.prototypePlaces[0], 'friends'));
  });
});

describe('077 year rows', () => {
  it('drops a year that has only relatives with 0 memories', () => {
    const place = {
      ...fx.prototypePlaces[0],
      years: [
        { year: 1950, people: [{ userId: 'member:r', avatar: 'r.jpg', relations: ['family'], memoryCount: 0 }] },
        { year: 2020, people: [{ userId: 'me', avatar: 'me.jpg', relations: ['self'], memoryCount: 2 }] },
      ],
    };
    const node = find(tree([place]).children, 'Colosseum');
    expect(node.years.map((y) => y.year)).toEqual([2020]);
    expect(yearView(place.years[0], 'everyone')).toBeNull();
  });
  it("a year's faces and count come only from its visible contributors", () => {
    const y = {
      year: 2022,
      people: [
        { userId: 'me', avatar: 'me.jpg', relations: ['self'], memoryCount: 2 },
        { userId: 'member:r', avatar: 'r.jpg', relations: ['family'], memoryCount: 0 },
        { userId: 'o', avatar: 'o.jpg', relations: ['friend'], memoryCount: 3 },
      ],
    };
    expect(yearView(y, 'everyone')).toMatchObject({ year: 2022, faces: ['me.jpg', 'o.jpg'], count: 5 });
    expect(yearView(y, 'family')).toMatchObject({ faces: ['me.jpg'], count: 2 });
  });
  it('one row per year, per chip', () => {
    const om = (b) => find(tree(fx.edgePlaces, b).children, 'Old Mill').years.map((y) => [y.year, y.count]);
    expect(om('everyone')).toEqual([[2021, 5], [2020, 2]]);
    expect(om('family')).toEqual([[2020, 2]]);
  });
});

describe('077 chip photo', () => {
  const covers = { everyone: 'https://cdn.test/c/all.jpg', family: 'https://cdn.test/c/fam.jpg', friends: null };
  const base = { ...fx.prototypePlaces[0], covers };
  const venue = pic('venue', 'p-colosseum', 'venue');

  it('takes the cover of the selected chip first', () => {
    expect(placePhotos(base, 'everyone', [venue])[0]).toEqual({ type: 'cover', url: covers.everyone });
    expect(placePhotos(base, 'family', [venue])[0]).toEqual({ type: 'cover', url: covers.family });
  });
  it('with no cover for the chip, falls to the approved venue picture, then the drawing', () => {
    expect(placePhotos(base, 'friends', [venue])).toEqual([
      { type: 'picture', role: 'venue', url: venue.thumbnailUrl, picture: venue },
      { type: 'drawing', drawing: 'generic' },
    ]);
  });
  it("never uses another chip's cover (FR-012)", () => {
    const urls = placePhotos(base, 'friends', []).map((x) => x.url);
    expect(urls).not.toContain(covers.family);
    expect(urls).not.toContain(covers.everyone);
  });
  it('the venue picture key compares without case', () => {
    const v = pic('venue', 'P-COLOSSEUM', 'venue');
    expect(placePhotos({ ...base, covers: {} }, 'everyone', [v])[0]).toMatchObject({ type: 'picture', role: 'venue' });
  });
  it('a place with nothing shows a drawing of its kind, else the generic drawing, never an empty box', () => {
    const bare = { ...base, covers: { everyone: null, family: null, friends: null } };
    expect(placePhotos(bare, 'everyone', [])).toEqual([{ type: 'drawing', drawing: 'generic' }]);
    expect(placePhotos({ ...bare, kind: 'park' }, 'everyone', [])).toEqual([{ type: 'drawing', drawing: 'park' }]);
    expect(placePhotos({ ...bare, kind: 'castle' }, 'everyone', [])).toEqual([{ type: 'drawing', drawing: 'generic' }]);
    expect(placePhotos({ id: 'z' }, 'family')).toEqual([{ type: 'drawing', drawing: 'generic' }]);
  });
  it('every place node carries the photo for its chip', () => {
    const t = (b) => find(buildPlacesTree([base], { button: b, pictures: [venue] }).children, 'Colosseum');
    expect(t('everyone').photo).toEqual({ type: 'cover', url: covers.everyone });
    expect(t('family').photo).toEqual({ type: 'cover', url: covers.family });
    expect(t('friends').photo).toMatchObject({ type: 'picture', role: 'venue' });
    expect(t('friends').photos[t('friends').photos.length - 1]).toEqual({ type: 'drawing', drawing: 'generic' });
  });
});

describe('077 chip recompute', () => {
  const geoX = (city) => ({ countryCode: 'XL', country: 'Xland', region: 'Xr', city });
  const mk = (id, name, city, people) => ({ id, name, subtitle: '', geography: geoX(city), covers: {}, years: [{ year: 2020, people }] });
  const me = (n) => ({ userId: 'me', avatar: 'me.jpg', relations: ['self'], memoryCount: n });
  const fr = (n) => ({ userId: 'o', avatar: 'o.jpg', relations: ['friend'], memoryCount: n });
  const fam = (n) => ({ userId: 's', avatar: 's.jpg', relations: ['family'], memoryCount: n });
  const places = [
    mk('a', 'Friend cafe', 'Fcity', [fr(4)]),
    mk('b', 'Home', 'Hcity', [me(2), fam(3)]),
    mk('c', 'Relatives only', 'Rcity', [{ userId: 'member:r', avatar: null, relations: ['family'], memoryCount: 0 }]),
  ];

  it('switching chip recomputes counts, faces, people and year rows from the same data (no network)', () => {
    const fetchSpy = jest.fn();
    global.fetch = fetchSpy;
    const ev = buildPlacesTree(places, { button: 'everyone' });
    const fa = buildPlacesTree(places, { button: 'family' });
    const fs = buildPlacesTree(places, { button: 'friends' });
    expect(find(ev.children, 'Home').contributors.total).toBe(2);
    expect(find(fs.children, 'Home').contributors.total).toBe(1);
    expect(find(fs.children, 'Home').years[0].faces).toEqual(['me.jpg']);
    expect(find(fa.children, 'Home').count).toBe(5);
    expect(find(fs.children, 'Home').count).toBe(2);
    expect(fetchSpy).not.toHaveBeenCalled();
    delete global.fetch;
  });
  it('under a chip, a level with no visible memory is hidden and parents add up only what remains', () => {
    const fa = buildPlacesTree(places, { button: 'family' });
    expect(find(fa.children, 'Friend cafe')).toBeNull();
    expect(find(fa.children, 'Fcity')).toBeNull();
    expect(find(fa.children, 'Relatives only')).toBeNull();
    expect(find(fa.children, 'Xland').count).toBe(5);
    expect(find(fa.children, 'Xland').placeCount).toBe(1);
    expect(find(fa.children, 'Xr').cityCount).toBe(1);
    const fs = buildPlacesTree(places, { button: 'friends' });
    expect(names(find(fs.children, 'Xr').children)).toEqual(['Fcity', 'Hcity']);
    expect(find(fs.children, 'Xland').count).toBe(6);
  });
  it('a country empty under a chip disappears entirely', () => {
    const onlyFriend = [mk('a', 'Friend cafe', 'Fcity', [fr(4)])];
    expect(buildPlacesTree(onlyFriend, { button: 'family' }).children).toEqual([]);
  });
});

describe('077 search by geography names', () => {
  // Subtitles blanked so only the geography can match.
  const plain = fx.prototypePlaces.map((p) => ({ ...p, subtitle: '' }));
  const s = (q) => buildPlacesTree(plain, { search: q });

  it('keeps matching a place name and address as before', () => {
    expect(placeIds(tree(fx.prototypePlaces, 'everyone', 'col').children)).toEqual(['p-colosseum']);
    expect(placeIds(tree(fx.prototypePlaces, 'everyone', 'overland').children)).toEqual(['p-oak-park']);
  });
  it('a matching country shows everything under it', () => {
    expect(placeIds(s('ital').children)).toEqual(['p-colosseum', 'p-ponte-vecchio', 'p-trastevere']);
  });
  it('a matching state shows everything under it, with its country above', () => {
    const t = s('LAZIO');
    expect(names(t.children)).toEqual(['Italy']);
    expect(names(find(t.children, 'Italy').children)).toEqual(['Lazio']);
    expect(placeIds(t.children)).toEqual(['p-colosseum', 'p-trastevere']);
  });
  it('a matching city shows everything under it, with its parents above', () => {
    const t = s('amman');
    expect(names(t.children)).toEqual(['Jordan']);
    expect(placeIds(t.children)).toEqual(['p-citadel', 'p-rainbow-street']);
  });
  it('one word can match a state and a city in different places', () => {
    const t = s('kansas');
    expect(placeIds(t.children)).toEqual(['p-oak-park', 'p-union-station']);
    expect(find(t.children, 'Missouri').children.map((c) => c.name)).toEqual(['Kansas City']);
  });
  it('a matching place keeps its parents (counts are only what matched)', () => {
    const t = s('trastevere');
    expect(find(t.children, 'Italy').count).toBe(5);
    expect(find(t.children, 'Rome').children.map((c) => c.place.name)).toEqual(['Trastevere']);
  });
  it('nothing matching gives an empty tree; tail groups are searched as before', () => {
    expect(s('zzz').children).toEqual([]);
    expect(names(s('lake').children)).toEqual(['No location']);
  });
});

describe('077 sort', () => {
  const me = (n) => [{ userId: 'me', avatar: 'me.jpg', relations: ['self'], memoryCount: n }];
  const mk = (id, name, geography, years, extra = {}) => ({ id, name, subtitle: '', geography, covers: {}, years, ...extra });
  const g = (countryCode, country, region = null, city = null) => ({ countryCode, country, region, city });
  const sortland = (city) => g('SL', 'Sortland', 'R', city);
  const places = [
    mk('zl', 'Zed place', g('ZL', 'Zedland'), [{ year: 2000, people: me(50) }]),
    mk('bl', 'Bee place', g('BL', 'Bland'), [{ year: 2026, people: me(1) }]),
    // Inside city C: Zeta 10 (2018), Mid 5 (2021), alpha 2 (2025).
    mk('z', 'Zeta', sortland('C'), [{ year: 2018, people: me(10) }]),
    mk('m', 'Mid', sortland('C'), [{ year: 2021, people: me(5) }]),
    mk('a', 'alpha', sortland('C'), [{ year: 2025, people: me(2) }]),
    mk('pend', 'Pending big', null, [{ year: 2027, people: me(100) }], { status: 'pending' }),
    mk('none', 'None big', null, [{ year: 2027, people: me(90) }], { status: 'none' }),
  ];
  const top = (opts) => names(buildPlacesTree(places, opts).children);
  const inCity = (opts) => names(find(buildPlacesTree(places, opts).children, 'C').children);

  it('offers Most memories (default), Recently visited and A to Z', () => {
    expect(SORTS).toEqual(['memories', 'recent', 'name']);
  });
  it('default is the existing order (most memories, then name), tails last', () => {
    expect(top({})).toEqual(['Zedland', 'Sortland', 'Bland', 'Still being placed', 'No location']);
    expect(top({ sort: 'memories' })).toEqual(top({}));
    expect(top({ sort: 'nonsense' })).toEqual(top({}));
  });
  it('A to Z at the panel level, case-insensitive, tails last', () => {
    expect(top({ sort: 'name' })).toEqual(['Bland', 'Sortland', 'Zedland', 'Still being placed', 'No location']);
  });
  it('Recently visited at the panel level uses the latest visible year, tails last', () => {
    expect(top({ sort: 'recent' })).toEqual(['Bland', 'Sortland', 'Zedland', 'Still being placed', 'No location']);
  });
  it('the panel sort orders states and cities too', () => {
    const more = [
      ...places,
      mk('q', 'Quiet', g('SL', 'Sortland', 'R', 'Apple'), [{ year: 2001, people: me(1) }]),
      mk('w', 'West', g('SL', 'Sortland', 'Aaa', 'W'), [{ year: 2002, people: me(1) }]),
    ];
    const sl = (opts) => find(buildPlacesTree(more, opts).children, 'Sortland');
    expect(names(sl({}).children)).toEqual(['R', 'Aaa']);
    expect(names(sl({ sort: 'name' }).children)).toEqual(['Aaa', 'R']);
    expect(names(find(sl({}).children, 'R').children)).toEqual(['C', 'Apple']);
    expect(names(find(sl({ sort: 'name' }).children, 'R').children)).toEqual(['Apple', 'C']);
    expect(names(find(sl({ sort: 'recent' }).children, 'R').children)).toEqual(['C', 'Apple']);
  });
  // 079 follow-up: was "the panel sort does not reorder a city's places; the city's own sort
  // does" (077). The per-city sort is gone (079 FR-001); the panel's one sort orders every level,
  // the places inside a city included ("One sort for the panel, applied at every level").
  it("the panel's one sort orders a city's places too; there is no sort of a city's own", () => {
    expect(inCity({})).toEqual(['Zeta', 'Mid', 'alpha']);
    expect(inCity({ sort: 'memories' })).toEqual(['Zeta', 'Mid', 'alpha']);
    expect(inCity({ sort: 'name' })).toEqual(['alpha', 'Mid', 'Zeta']);
    expect(inCity({ sort: 'recent' })).toEqual(['alpha', 'Mid', 'Zeta']);
    // A leftover per-city option is ignored: only the panel sort counts.
    const cKey = 'c:SL/r:R/t:C';
    expect(inCity({ citySorts: { [cKey]: 'name' } })).toEqual(['Zeta', 'Mid', 'alpha']);
    expect(inCity({ sort: 'name', citySorts: { [cKey]: 'memories' } })).toEqual(['alpha', 'Mid', 'Zeta']);
  });
  it('Recently visited follows the chip: a year the chip hides does not count', () => {
    const fr = (n) => [{ userId: 'o', avatar: 'o.jpg', relations: ['friend'], memoryCount: n }];
    const ps = [
      mk('x', 'Old me new friend', sortland('C'), [{ year: 2026, people: fr(1) }, { year: 2010, people: me(9) }]),
      mk('y', 'Mid me', sortland('C'), [{ year: 2015, people: me(1) }]),
    ];
    const order = (button) =>
      names(find(buildPlacesTree(ps, { button, sort: 'recent' }).children, 'C').children);
    expect(order('friends')).toEqual(['Old me new friend', 'Mid me']);
    expect(order('family')).toEqual(['Mid me', 'Old me new friend']);
  });
  it('a tie on the year is broken by lastVisited under Everyone only, then the default order', () => {
    const ps = [
      mk('p1', 'P1', sortland('C'), [{ year: 2025, people: me(3) }], { lastVisited: '2025-03-01T00:00:00Z' }),
      mk('p2', 'P2', sortland('C'), [{ year: 2025, people: me(1) }], { lastVisited: '2025-09-01T00:00:00Z' }),
    ];
    const order = (button) =>
      names(find(buildPlacesTree(ps, { button, sort: 'recent' }).children, 'C').children);
    expect(order('everyone')).toEqual(['P2', 'P1']);
    expect(order('family')).toEqual(['P1', 'P2']);
  });
  it('tail groups stay unchanged: pending then none, last, under every sort', () => {
    SORTS.forEach((sort) => expect(top({ sort }).slice(-2)).toEqual(['Still being placed', 'No location']));
  });
});

describe('firstPlacePath (077 US1 scenario 1: open the path to the first place on first load)', () => {
  const geo = (country, code, region, city) => ({ country, countryCode: code, region, city });
  const mk = (id, g, n = 1) => ({
    id, name: id, geography: g, status: null,
    years: [{ year: 2020, people: [{ userId: 'me', relations: ['self'], memoryCount: n }], memoryCount: n }],
  });

  it('returns country > state > city of the first place in tree order', () => {
    const t = tree([
      mk('a', geo('Italy', 'IT', 'Lazio', 'Rome'), 1),
      mk('b', geo('United States', 'US', 'Kansas', 'Lenexa'), 5),
      mk('c', geo('United States', 'US', 'Kansas', 'Olathe'), 1),
    ]);
    expect(firstPlacePath(t)).toEqual(['c:US', 'c:US/r:Kansas', 'c:US/r:Kansas/t:Lenexa']);
  });

  it('stops where the first place sits when a level is missing', () => {
    expect(firstPlacePath(tree([mk('a', geo('Jordan', 'JO', null, 'Amman'))]))).toEqual(['c:JO', 'c:JO/t:Amman']);
    expect(firstPlacePath(tree([mk('a', { country: 'Jordan', countryCode: 'JO' })]))).toEqual(['c:JO']);
  });

  it('is empty when there are no places', () => {
    expect(firstPlacePath(tree([]))).toEqual([]);
  });

  it('opening its keys draws exactly that path', () => {
    const t = tree([
      mk('a', geo('Italy', 'IT', 'Lazio', 'Rome'), 3),
      mk('b', geo('Italy', 'IT', 'Lazio', 'Tivoli'), 1),
      mk('c', geo('Jordan', 'JO', 'Amman', 'Amman'), 1),
    ]);
    const rows = visibleRows(t, new Set(firstPlacePath(t)));
    expect(rows.map((r) => r.key)).toEqual([
      'c:IT', 'c:IT/r:Lazio', 'c:IT/r:Lazio/t:Rome', 'p:a', 'c:IT/r:Lazio/t:Tivoli', 'c:JO',
    ]);
  });
});

describe('082 visibleCircles and newestFirst', () => {
  const { visibleCircles, newestFirst } = require('../placesTree');
  const pp = (userId, relations, memoryCount) => ({ userId, relations, memoryCount, avatar: `${userId}.jpg` });

  it('puts the viewer first, then the others in the order given', () => {
    const r = visibleCircles([pp('a', ['friend'], 9), pp('me', ['self'], 1), pp('b', ['family'], 3)]);
    expect(r.shown.map((x) => x.userId)).toEqual(['me', 'a', 'b']);
    expect(r.extra).toBe(0);
  });
  it('shows at most three and counts the rest as extra', () => {
    const people = [pp('a', ['friend'], 9), pp('b', ['friend'], 8), pp('me', ['self'], 1), pp('c', ['friend'], 7), pp('d', ['friend'], 6)];
    const r = visibleCircles(people);
    expect(r.shown.map((x) => x.userId)).toEqual(['me', 'a', 'b']);
    expect(r.extra).toBe(2);
  });
  it('one, two or three people give that many circles and no extra', () => {
    for (const n of [1, 2, 3]) {
      const r = visibleCircles(Array.from({ length: n }, (_, i) => pp(`u${i}`, ['friend'], 1)));
      expect(r.shown).toHaveLength(n);
      expect(r.extra).toBe(0);
    }
  });
  it('drops people with no memories there, the viewer included', () => {
    const r = visibleCircles([pp('me', ['self'], 0), pp('a', ['family'], 0), pp('b', ['friend'], 2)]);
    expect(r.shown.map((x) => x.userId)).toEqual(['b']);
    expect(r.extra).toBe(0);
  });
  it('honours max and tolerates nothing', () => {
    expect(visibleCircles([pp('a', [], 1), pp('b', [], 1)], { max: 1 })).toEqual({ shown: [expect.objectContaining({ userId: 'a' })], extra: 1 });
    expect(visibleCircles(undefined)).toEqual({ shown: [], extra: 0 });
  });
  it('sorts years newest first without changing the input', () => {
    const years = [{ year: 2019 }, { year: 2023 }, { year: 2020 }];
    expect(newestFirst(years).map((y) => y.year)).toEqual([2023, 2020, 2019]);
    expect(years.map((y) => y.year)).toEqual([2019, 2023, 2020]);
  });
  it('leaves contributorsOf with four circles', () => {
    const people = ['a', 'b', 'c', 'd', 'e'].map((u) => pp(u, ['friend'], 1));
    expect(contributorsOf({ years: [{ year: 2020, people }] }, 'everyone').shown).toHaveLength(4);
  });
});
