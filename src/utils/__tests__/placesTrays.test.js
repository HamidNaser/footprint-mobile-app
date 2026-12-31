/**
 * 079 T034 fix -- which places sit in a city's soft tray (FR-003).
 *
 * buildPlacesTree lists a group's own places beside its child groups, sorted together: a place
 * with a state but no city sits directly under the state, beside its cities; a place with only a
 * country sits under the country, beside its states. Only a city's own places belong in that
 * city's tray (as on the web, where the tray is a class on a city's children only). A place whose
 * parent is a state, a country or a tail group is drawn flat, never in a city's tray, and never
 * carries a city's tray key.
 */
import { buildPlacesTree, visibleRows, groupPlaceRuns } from '../placesTree';

const person = { userId: 'u1', name: 'U', memoryCount: 1, isViewer: true, relations: [] };
const place = (id, name, geography, memories) => ({
  id, name, geography, years: [{ year: 2025, people: [{ ...person, memoryCount: memories }] }],
});
// Sorted by most memories, so the order inside Kansas is: Lenexa (9), X (5), Overland Park (2).
const PLACES = [
  place('house', 'Willow house', { countryCode: 'US', country: 'United States', region: 'Kansas', city: 'Lenexa' }, 5),
  place('shops', 'Shops', { countryCode: 'US', country: 'United States', region: 'Kansas', city: 'Lenexa' }, 4),
  place('x', 'Prairie spot', { countryCode: 'US', country: 'United States', region: 'Kansas' }, 5),
  place('op', 'Op cafe', { countryCode: 'US', country: 'United States', region: 'Kansas', city: 'Overland Park' }, 2),
  place('y', 'Somewhere in the US', { countryCode: 'US', country: 'United States' }, 1),
  place('none', 'Nowhere', null, 1),
];

const US = 'c:US';
const KANSAS = 'c:US/r:Kansas';
const LENEXA = 'c:US/r:Kansas/t:Lenexa';
const OP = 'c:US/r:Kansas/t:Overland Park';
const NONE = (tree) => tree.children[tree.children.length - 1].key;

const runs = (openKeys) => {
  const tree = buildPlacesTree(PLACES, { sort: 'memories' });
  const keys = typeof openKeys === 'function' ? openKeys(tree) : openKeys;
  return groupPlaceRuns(visibleRows(tree, new Set(keys)));
};
/** A readable outline: group keys, `tray <parent>: [ids]`, or `place <id>` for a flat place. */
const outline = (out) => out.map((r) => {
  if (r.kind === 'tray') return `tray ${r.parentKey}: ${r.places.map((p) => p.node.place.id).join(',')}`;
  if (r.kind === 'place') return `place ${r.node.place.id}`;
  return r.key;
});

describe('079 T034 fix groupPlaceRuns: only a city\'s own places sit in its tray (FR-003)', () => {
  it('the tree really mixes a direct place with the cities under Kansas (the case under test)', () => {
    const tree = buildPlacesTree(PLACES, { sort: 'memories' });
    const kansas = tree.children[0].children.find((c) => c.key === KANSAS);
    expect(kansas.children.map((c) => c.key)).toEqual([LENEXA, 'p:x', OP]);
  });

  it('city open: Lenexa\'s tray holds only its places; the state\'s own place is flat after it', () => {
    expect(outline(runs([US, KANSAS, LENEXA]))).toEqual([
      US, KANSAS, LENEXA, `tray ${LENEXA}: house,shops`, 'place x', OP, 'place y', expect.any(String),
    ]);
  });

  it('city closed: the state\'s own place is flat, with no tray and no city tray key', () => {
    const out = runs([US, KANSAS]);
    expect(outline(out)).toEqual([US, KANSAS, LENEXA, 'place x', OP, 'place y', expect.any(String)]);
    expect(out.some((r) => r.kind === 'tray')).toBe(false);
  });

  it('two open cities each get their own tray, even with a flat place between them', () => {
    expect(outline(runs([US, KANSAS, LENEXA, OP]))).toEqual([
      US, KANSAS, LENEXA, `tray ${LENEXA}: house,shops`, 'place x', OP, `tray ${OP}: op`, 'place y', expect.any(String),
    ]);
  });

  it('a country-level place and a tail group\'s places are flat, never in a tray', () => {
    const out = runs((tree) => [US, NONE(tree)]);
    expect(outline(out)).toEqual([US, KANSAS, 'place y', NONE(buildPlacesTree(PLACES)), 'place none']);
    expect(out.some((r) => r.kind === 'tray')).toBe(false);
  });

  it('a flat place keeps its row (key and depth) for the screen to indent', () => {
    const x = runs([US, KANSAS]).find((r) => r.kind === 'place' && r.node.place.id === 'x');
    expect(x).toMatchObject({ key: 'p:x', depth: 2 });
  });

  it('a tray takes the depth of the city\'s children and a key of its own', () => {
    const tray = runs([US, KANSAS, LENEXA]).find((r) => r.kind === 'tray');
    expect(tray).toMatchObject({ parentKey: LENEXA, depth: 3, key: `tray:${LENEXA}` });
  });
});
