/**
 * 082 T007 -- the Tree style's list (RED half; T008 builds src/components/places/styles/tree/).
 *
 * `TreeStyleList` (default export of ../tree/TreeStyleList) receives PlacesStyleListProps
 * (registry.js). The props here are built with the real helpers in utils/placesTree.js, the way
 * PlacesScreen builds them (buildPlacesTree -> visibleRows -> groupPlaceRuns).
 *
 * testIDs T008 must provide (G = a group node's key, P = place id, Y = year):
 *   tree-list                       the root view
 *   tree-row-country|state|city     indent wrapper of a group row (marginLeft or paddingLeft 0 / 28 / 42);
 *                                   also the node whose onLayout T008 measures for lines and dots
 *   tree-row-tail                   the same, for "No location" and "Still being placed" (indent 0)
 *   tree-row-address                indent wrapper (38) of an address row or open card; onLayout measured
 *   tree-group-G                    the pressable group row: onPress -> onToggleGroup(G)
 *   tree-name-G / tree-name-P       the name Text of a group / address (wraps: no numberOfLines of 1)
 *   tree-dot-G                      8px dot of a state or city (G = its key); absolute, `top`, `width`
 *   tree-line-G                     line joining state/city G to its parent; absolute, `top`, `height`
 *   tree-line-places-G              line beside the addresses of city G
 *   tree-place-P                    pressable address row: onPress -> onPlacePress(place)
 *   tree-arrow-P                    its own arrow button: onPress -> onTogglePlaceOpen(P); >= 44pt
 *   tree-circles-P                  the circles on the address row / open card header
 *   tree-card-P                     the outer card of an OPEN address (absent when closed)
 *   tree-years-P                    the inner years box (open only)
 *   tree-year-P-Y                   one year row (pressable: onPress -> onYearPress(place, yearNode)); >= 44pt
 *   tree-year-circles-P-Y           the circles of a year row
 *   tree-year-line-P                the vertical line joining calendar circles
 *   tree-year-dot-P-N               5px dot between year row N and N+1 (N = 0..)
 *   tree-circle                     one person's circle (host View); tree-circle-more the "+N" chip
 * Layout: onLayout on tree-row-* and tree-year-P-Y reports positions in one shared coordinate
 * space (rows: the list; year rows: the years box). A dot's / line's `top` and `height` come
 * from those numbers: dot centre = y + height / 2.
 * Dots and lines are ABSOLUTE SIBLINGS in one coordinate layer (the same parent, so their `top`
 * values are comparable). Layer rule (design 5.1: "dots are solid and drawn over every line"):
 * each dot has a numeric `zIndex` strictly greater than the `zIndex` of every line in its layer
 * (a line without one counts as 0), a non-transparent backgroundColor, and
 * borderRadius >= width / 2. Order of rendering is NOT the rule; zIndex is.
 * Style rule: styles of rows, arrows and year rows are read from the HOST (View) node, so they
 * must be plain objects/arrays (not function styles); onPress/onLayout are read from the
 * element that carries the testID (host or its composite wrapper). Address rows are measured
 * by host element, in render order: p1, p2, p3 (Lenexa), p4 (Topeka), then p6, p5.
 */
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

jest.mock('../../../media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props) => ReactLib.createElement(View, { testID: 'derivative-image', style: props.style }) };
});

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Image, StyleSheet } from 'react-native';
import TreeStyleList from '../tree/TreeStyleList';
import { buildPlacesTree, visibleRows, groupPlaceRuns } from '../../../../utils/placesTree';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---- fixtures -------------------------------------------------------------------------------

const person = (userId, name, avatar, memoryCount, relations = ['family']) => ({ userId, name, avatar, memoryCount, relations });
const VIEWER = person('v', 'Zed', null, 2, ['self']);
const ANNA = person('a', 'Anna', 'https://example.test/anna.jpg', 6);
const BOB = person('b', 'Bob', null, 5);
const CY = person('c', 'Cy', null, 3);
const DEE = person('d', 'Dee', null, 1);

const lenexa = { country: 'United States', countryCode: 'US', region: 'Kansas', city: 'Lenexa' };
const topeka = { country: 'United States', countryCode: 'US', region: 'Kansas', city: 'Topeka' };
const mk = (id, name, geography, years, extra = {}) => ({ id, name, subtitle: '', geography, years, ...extra });

const places = [
  mk('p1', '10 Maple St', lenexa, [
    { year: 2016, people: [VIEWER, ANNA] },
    { year: 2026, people: [VIEWER, ANNA, BOB, CY, DEE] },
    { year: 2021, people: [ANNA] },
  ]),
  mk('p2', '12 Maple St', lenexa, [{ year: 2020, people: [BOB] }, { year: 2019, people: [CY] }]),
  mk('p3', '22 Cedar Ave', lenexa, [{ year: 2018, people: [ANNA, BOB] }]),
  mk('p4', 'A Very Long Address Name That Needs More Than One Line To Be Read In Full', topeka, [{ year: 2015, people: [DEE] }]),
  mk('p5', 'Unknown location', null, [{ year: 2014, people: [ANNA] }], { status: 'none' }),
  mk('p6', 'Somewhere new', null, [{ year: 2013, people: [BOB] }], { status: 'pending' }),
];

const COUNTRY = 'c:US';
const STATE = 'c:US/r:Kansas';
const LENEXA = 'c:US/r:Kansas/t:Lenexa';
const TOPEKA = 'c:US/r:Kansas/t:Topeka';
const ALL_OPEN = [COUNTRY, STATE, LENEXA, TOPEKA, 'none', 'pending'];

const propsFor = (over = {}) => {
  const { data = places, open = ALL_OPEN, searching = false, build = {}, ...rest } = over;
  const tree = buildPlacesTree(data, { button: 'everyone', ...build });
  const openKeys = new Set(open);
  const rows = visibleRows(tree, openKeys, { searching });
  return {
    tree, rows, drawnRows: groupPlaceRuns(rows), openKeys, searching,
    onToggleGroup: jest.fn(), openPlaceIds: new Set(), onTogglePlaceOpen: jest.fn(),
    onPlacePress: jest.fn(), onYearPress: jest.fn(), selectedPlaceId: null,
    pictures: [], credits: [], onShowCredits: jest.fn(), viewer: { id: 'v' },
    themeName: 'white', button: 'everyone', ...rest,
  };
};

const render = (props) => {
  let r;
  act(() => { r = TestRenderer.create(<TreeStyleList {...props} />); });
  return r;
};

// ---- helpers --------------------------------------------------------------------------------

const all = (r, id) => r.root.findAll((n) => n.props.testID === id);
const find = (r, id) => {
  const hit = all(r, id)[0];
  if (!hit) throw new Error(`no element with testID ${id}`);
  return hit;
};
const has = (r, id) => all(r, id).length > 0;
const hosts = (node, id) => node.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const press = (node) => act(() => { node.props.onPress({ stopPropagation() {}, preventDefault() {} }); });
const hostsOf = (r, id) => r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const hostStyle = (r, id) => {
  const h = hostsOf(r, id)[0];
  if (!h) throw new Error(`no host element with testID ${id}`);
  return StyleSheet.flatten(h.props.style) || {};
};
const layout = (r, id, rect, index = 0) => {
  const node = hostsOf(r, id)[index];
  if (!node) throw new Error(`no host element ${index} with testID ${id}`);
  act(() => { node.props.onLayout({ nativeEvent: { layout: { x: 0, width: 390, ...rect } } }); });
};
const textOf = (node) => {
  const walk = (n) => {
    if (typeof n === 'string') return n;
    if (!n || (n.props && typeof n.props.testID === 'string' && n.props.testID.startsWith('icon-'))) return '';
    return (n.children || []).map(walk).join('');
  };
  return walk(node);
};
const allText = (r) => textOf(r.root);
const indentOf = (node) => { const s = styleOf(node); return s.marginLeft ?? s.paddingLeft ?? 0; };
// the touch size a control offers: its own size plus any hitSlop
const reach = (r, id, key) => {
  const node = find(r, id);
  const host = hostsOf(r, id)[0] || node;
  const s = StyleSheet.flatten(host.props.style) || {};
  const slop = node.props.hitSlop || host.props.hitSlop || {};
  const own = key === 'h' ? (s.height ?? s.minHeight ?? 0) : (s.width ?? s.minWidth ?? 0);
  const extra = key === 'h' ? (slop.top || 0) + (slop.bottom || 0) : (slop.left || 0) + (slop.right || 0);
  return own + extra;
};
const centre = (rect) => rect.y + rect.height / 2;

// ---- tests ----------------------------------------------------------------------------------

describe('TreeStyleList: address arrow target', () => {
  it('the arrow is itself 44 wide and 44 high, with no reliance on hitSlop outside its row', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1']) }));
    for (const id of ['tree-arrow-p1', 'tree-arrow-p3']) {
      const node = find(r, id);
      const host = hostsOf(r, id)[0] || node;
      const st = StyleSheet.flatten(host.props.style) || {};
      expect(st.width).toBeGreaterThanOrEqual(44);
      expect(st.height).toBeGreaterThanOrEqual(44);
      expect(node.props.hitSlop || host.props.hitSlop).toBeUndefined();
    }
  });
});

describe('TreeStyleList: several addresses open', () => {
  it('draws both open addresses with their years, and each arrow toggles only its own id', () => {
    const props = propsFor({ openPlaceIds: new Set(['p1', 'p2']) });
    const r = render(props);
    expect(has(r, 'tree-card-p1')).toBe(true);
    expect(has(r, 'tree-card-p2')).toBe(true);
    expect(has(r, 'tree-year-p1-2026')).toBe(true);
    expect(has(r, 'tree-year-p2-2020')).toBe(true);
    // p3 is closed: no card, no years
    expect(has(r, 'tree-card-p3')).toBe(false);
    expect(has(r, 'tree-year-p3-2018')).toBe(false);

    press(find(r, 'tree-arrow-p2'));
    expect(props.onTogglePlaceOpen).toHaveBeenCalledTimes(1);
    expect(props.onTogglePlaceOpen).toHaveBeenCalledWith('p2');
    expect(props.onPlacePress).not.toHaveBeenCalled();
    press(find(r, 'tree-arrow-p3'));
    expect(props.onTogglePlaceOpen).toHaveBeenLastCalledWith('p3');
  });

  it('ignores open ids that are not in the list', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['gone', 'p1']) }));
    expect(has(r, 'tree-card-p1')).toBe(true);
    expect(has(r, 'tree-card-gone')).toBe(false);
  });

  it('a tap elsewhere on an address opens the detail view; a year row opens that year', () => {
    const props = propsFor({ openPlaceIds: new Set(['p1']) });
    const r = render(props);
    press(find(r, 'tree-place-p3'));
    expect(props.onPlacePress).toHaveBeenCalledWith(expect.objectContaining({ id: 'p3' }));
    expect(props.onTogglePlaceOpen).not.toHaveBeenCalled();
    press(find(r, 'tree-place-p1'));
    expect(props.onPlacePress).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p1' }));

    press(find(r, 'tree-year-p1-2021'));
    expect(props.onYearPress).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }), expect.objectContaining({ year: 2021 }));
  });

  it('a tap on a group heading toggles that group', () => {
    const props = propsFor();
    const r = render(props);
    press(find(r, `tree-group-${LENEXA}`));
    expect(props.onToggleGroup).toHaveBeenCalledWith(LENEXA);
  });
});

describe('TreeStyleList: counts and texts', () => {
  it('a city row says how many places it holds; the open card says how many people', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1']) }));
    expect(textOf(find(r, `tree-group-${LENEXA}`))).toMatch(/3 places/);
    expect(textOf(find(r, `tree-group-${TOPEKA}`))).toMatch(/1 place\b/);
    expect(textOf(find(r, 'tree-card-p1'))).toMatch(/5 people/);
    // a closed address does not show the people count
    expect(textOf(find(r, 'tree-place-p3'))).not.toMatch(/people/);
  });

  it('draws only text from the data: no names and no relation words (accessibility labels are fine)', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1', 'p2', 'p3']) }));
    const text = allText(r);
    for (const word of ['Anna', 'Bob', 'Dee', 'Zed', 'Father', 'Mother', 'Brother', 'Sister', 'You &', 'family', 'friend']) {
      expect(text).not.toContain(word);
    }
  });

  it('shows the years of an open card newest first, one row per year', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1']) }));
    const order = all(r, 'tree-years-p1')[0]
      .findAll((n) => typeof n.type === 'string' && /^tree-year-p1-\d{4}$/.test(n.props.testID || ''))
      .map((n) => n.props.testID);
    expect(order).toEqual(['tree-year-p1-2026', 'tree-year-p1-2021', 'tree-year-p1-2016']);
  });
});

describe('TreeStyleList: people circles', () => {
  const circlesOf = (r, id) => hosts(find(r, id), 'tree-circle');

  it('draws at most three circles then "+N", the viewer first', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1']) }));
    // p1 has five people: Zed (viewer), Anna, Bob, Cy, Dee
    const circles = circlesOf(r, 'tree-circles-p1');
    expect(circles).toHaveLength(3);
    expect(textOf(circles[0])).toBe('Z'); // the viewer's initial, first although they have fewer memories
    expect(circles[1].findAllByType(Image).map((i) => i.props.source.uri)).toEqual(['https://example.test/anna.jpg']);
    expect(textOf(circles[2])).toBe('B');
    expect(textOf(find(r, 'tree-circles-p1'))).toContain('+2');
    expect(hosts(find(r, 'tree-circles-p1'), 'tree-circle-more')).toHaveLength(1);
  });

  it('draws one, two or three people with no "+N"', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1', 'p2', 'p3']) }));
    // p4 is closed with one person; p2 has two (Bob, Cy); p3 has two (Anna, Bob)
    expect(circlesOf(r, 'tree-circles-p4')).toHaveLength(1);
    expect(circlesOf(r, 'tree-circles-p2')).toHaveLength(2);
    expect(circlesOf(r, 'tree-circles-p3')).toHaveLength(2);
    for (const id of ['tree-circles-p4', 'tree-circles-p2', 'tree-circles-p3']) {
      expect(textOf(find(r, id))).not.toMatch(/\+\d/);
      expect(hosts(find(r, id), 'tree-circle-more')).toHaveLength(0);
    }
  });

  it('a year row follows the same rule: viewer first, three, then "+N"', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1']) }));
    const year2026 = circlesOf(r, 'tree-year-circles-p1-2026');
    expect(year2026).toHaveLength(3);
    expect(textOf(year2026[0])).toBe('Z');
    expect(textOf(find(r, 'tree-year-circles-p1-2026'))).toContain('+2');
    expect(circlesOf(r, 'tree-year-circles-p1-2021')).toHaveLength(1);
    expect(textOf(find(r, 'tree-year-circles-p1-2021'))).not.toMatch(/\+\d/);
  });

  it('a person without a photo is their initial', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p2']) }));
    const [first] = hosts(find(r, 'tree-circles-p2'), 'tree-circle');
    expect(textOf(first)).toBe('B');
    expect(first.findAllByType(Image)).toHaveLength(0);
  });
});

describe('TreeStyleList: the two groups with no place of their own', () => {
  it('draws no tree lines or dots for "No location" or "Still being placed"', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p5']) }));
    expect(textOf(find(r, 'tree-group-none'))).toMatch(/No location/);
    expect(textOf(find(r, 'tree-group-pending'))).toMatch(/Still being placed/);
    expect(has(r, 'tree-row-tail')).toBe(true);
    for (const id of ['tree-dot-none', 'tree-dot-pending', 'tree-line-none', 'tree-line-pending',
      'tree-line-places-none', 'tree-line-places-pending']) {
      expect(has(r, id)).toBe(false);
    }
    // their addresses are still drawn
    expect(has(r, 'tree-place-p5')).toBe(true);
    expect(has(r, 'tree-place-p6')).toBe(true);
  });
});

describe('TreeStyleList: search, sort and states', () => {
  const nameOrder = (r) => r.root
    .findAll((n) => typeof n.type === 'string' && /^tree-name-p\d$/.test(n.props.testID || ''))
    .map((n) => n.props.testID.replace('tree-name-', ''));

  it('draws groups open while searching, even when nothing is in openKeys', () => {
    const props = propsFor({ open: [], searching: true, build: { search: 'lenexa' } });
    const r = render(props);
    expect(has(r, `tree-group-${LENEXA}`)).toBe(true);
    expect(has(r, 'tree-place-p1')).toBe(true);
    expect(has(r, 'tree-place-p4')).toBe(false); // Topeka does not match
  });

  it('keeps the order of the rows it is given (the sort is already applied)', () => {
    const byName = render(propsFor({ build: { sort: 'name' } }));
    expect(nameOrder(byName)).toEqual(['p1', 'p2', 'p3', 'p4', 'p6', 'p5']);
    const reversed = propsFor({ build: { sort: 'name' } });
    // the same tree with Lenexa's addresses reversed: the list must follow the rows, not re-sort
    // rows are: Lenexa, p1, p2, p3, Topeka, p4, ... -- swap p1 and p3 in place (Topeka's p4 stays put)
    const rows = [...reversed.rows];
    const i1 = rows.findIndex((row) => row.key === 'p:p1');
    const i3 = rows.findIndex((row) => row.key === 'p:p3');
    expect(i3).toBe(i1 + 2);
    [rows[i1], rows[i3]] = [rows[i3], rows[i1]];
    reversed.rows = rows;
    reversed.drawnRows = groupPlaceRuns(reversed.rows);
    expect(nameOrder(render(reversed))).toEqual(['p3', 'p2', 'p1', 'p4', 'p6', 'p5']);
  });

  it('renders an empty root for no rows, and does not break', () => {
    const r = render(propsFor({ data: [] }));
    expect(has(r, 'tree-list')).toBe(true);
    expect(all(r, 'tree-row-address')).toHaveLength(0);
    expect(all(r, `tree-group-${COUNTRY}`)).toHaveLength(0);
  });
});

describe('TreeStyleList: indents and sizes', () => {
  it('indents country 0, state 28, city 42, address 38', () => {
    const r = render(propsFor());
    expect(indentOf(find(r, 'tree-row-country'))).toBe(0);
    expect(indentOf(find(r, 'tree-row-state'))).toBe(28);
    expect(indentOf(find(r, 'tree-row-city'))).toBe(42);
    expect(all(r, 'tree-row-address').length).toBeGreaterThan(0);
    expect(all(r, 'tree-row-address').every((n) => indentOf(n) === 38)).toBe(true);
  });

  it('gives the arrow and every year row a touch target of at least 44pt', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1']) }));
    for (const id of ['tree-arrow-p1', 'tree-arrow-p3']) {
      expect(reach(r, id, 'h')).toBeGreaterThanOrEqual(44);
      expect(reach(r, id, 'w')).toBeGreaterThanOrEqual(44);
    }
    for (const y of [2026, 2021, 2016]) {
      expect(reach(r, `tree-year-p1-${y}`, 'h')).toBeGreaterThanOrEqual(44);
    }
  });

  it('lets group and address names wrap (never one line)', () => {
    const r = render(propsFor());
    for (const id of [`tree-name-${LENEXA}`, `tree-name-${STATE}`, `tree-name-${COUNTRY}`, 'tree-name-p4']) {
      const n = find(r, id).props.numberOfLines;
      expect(n === undefined || n === 0 || n > 1).toBe(true);
    }
    expect(textOf(find(r, 'tree-name-p4'))).toContain('Needs More Than One Line To Be Read In Full');
  });
});

describe('TreeStyleList: icons', () => {
  it('uses Ionicons for chevrons and calendar (no pin), and no text glyph arrows', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1']) }));
    const icons = r.root.findAll((n) => typeof n.type === 'string' && /^icon-/.test(n.props.testID || ''))
      .map((n) => n.props.testID);
    expect(icons.some((id) => /chevron-down/.test(id))).toBe(true); // closed group / address
    expect(icons.some((id) => /chevron-up/.test(id))).toBe(true); // open address arrow
    expect(icons.some((id) => /chevron-forward|chevron-right/.test(id))).toBe(true); // year rows
    expect(icons.some((id) => /calendar/.test(id))).toBe(true);
    // 082 final fix 1: the approved drawing has no pin before a Tree address name.
    expect(icons.some((id) => /location|pin/.test(id))).toBe(false);
    expect(allText(r)).not.toMatch(/[⌄⌃›‹▾▴▸⌵∨∧>]/);
  });
});

describe('TreeStyleList: lines and dots are measured from the rows', () => {
  const rects = {
    country: { y: 0, height: 52 },
    state: { y: 60, height: 46 },
    city: { y: 113, height: 44 },
  };
  const measure = (r, over = {}) => {
    const rc = { ...rects, ...over };
    layout(r, 'tree-row-country', rc.country);
    layout(r, 'tree-row-state', rc.state);
    layout(r, 'tree-row-city', rc.city); // the first city (Lenexa)
    return rc;
  };
  const dotCentre = (r, key) => {
    const s = hostStyle(r, `tree-dot-${key}`);
    return s.top + s.width / 2;
  };

  it('draws solid dots and lines as absolute Views for state and city', () => {
    const r = render(propsFor());
    measure(r);
    for (const id of [`tree-dot-${STATE}`, `tree-dot-${LENEXA}`, `tree-line-${STATE}`, `tree-line-${LENEXA}`, `tree-line-places-${LENEXA}`]) {
      expect(styleOf(find(r, id)).position).toBe('absolute');
    }
    expect(styleOf(find(r, `tree-dot-${STATE}`)).width).toBe(8);
  });

  it('draws dots solid, round and above every line', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1']) }));
    measure(r);
    layout(r, 'tree-year-p1-2026', { y: 0, height: 44 });
    layout(r, 'tree-year-p1-2021', { y: 45, height: 44 });
    layout(r, 'tree-year-p1-2016', { y: 90, height: 44 });
    const lineIds = [`tree-line-${STATE}`, `tree-line-${LENEXA}`, `tree-line-places-${LENEXA}`];
    const maxLineZ = Math.max(...lineIds.map((id) => hostStyle(r, id).zIndex ?? 0));
    const solid = (bg) => typeof bg === 'string' && bg !== 'transparent' && !/^rgba\(.*,\s*0(\.0+)?\s*\)$/.test(bg);
    for (const id of [`tree-dot-${STATE}`, `tree-dot-${LENEXA}`]) {
      const s = hostStyle(r, id);
      expect(solid(s.backgroundColor)).toBe(true);
      expect(s.borderRadius).toBeGreaterThanOrEqual(s.width / 2);
      expect(typeof s.zIndex).toBe('number');
      expect(s.zIndex).toBeGreaterThan(maxLineZ);
    }
    // the calendar dots follow the same rule against the calendar line
    const yearLineZ = hostStyle(r, 'tree-year-line-p1').zIndex ?? 0;
    for (const n of [0, 1]) {
      const s = hostStyle(r, `tree-year-dot-p1-${n}`);
      expect(solid(s.backgroundColor)).toBe(true);
      expect(s.borderRadius).toBeGreaterThanOrEqual(s.width / 2);
      expect(s.zIndex).toBeGreaterThan(yearLineZ);
    }
  });

  it('puts each dot at the middle of its child row', () => {
    const r = render(propsFor());
    const rc = measure(r);
    expect(dotCentre(r, STATE)).toBe(centre(rc.state));
    expect(dotCentre(r, LENEXA)).toBe(centre(rc.city));
  });

  it('keeps the dot at the middle of a taller row (a name on two lines)', () => {
    const r = render(propsFor());
    const rc = measure(r, { city: { y: 113, height: 70 } });
    expect(dotCentre(r, LENEXA)).toBe(centre(rc.city));
    // and it follows the row when it is measured again
    layout(r, 'tree-row-city', { y: 113, height: 90 });
    expect(dotCentre(r, LENEXA)).toBe(113 + 45);
  });

  it('joins country to state and state to city with unbroken lines ending in the child dot', () => {
    const r = render(propsFor());
    const rc = measure(r);
    const toState = styleOf(find(r, `tree-line-${STATE}`));
    expect(toState.top).toBeGreaterThanOrEqual(rc.country.y);
    expect(toState.top).toBeLessThan(centre(rc.state));
    expect(toState.top + toState.height).toBe(centre(rc.state));
    // the state-to-city line starts at the state's dot
    const toCity = styleOf(find(r, `tree-line-${LENEXA}`));
    expect(toCity.top).toBe(dotCentre(r, STATE));
    expect(toCity.top + toCity.height).toBe(centre(rc.city));
  });

  it('runs one line from the city dot down beside its addresses, without branches', () => {
    const r = render(propsFor());
    measure(r);
    // host address rows in render order: p1, p2, p3 (Lenexa), p4 (Topeka), p6, p5
    expect(hostsOf(r, 'tree-row-address')).toHaveLength(6);
    layout(r, 'tree-row-address', { y: 165, height: 50 }, 0); // p1
    layout(r, 'tree-row-address', { y: 222, height: 50 }, 1); // p2
    layout(r, 'tree-row-address', { y: 279, height: 50 }, 2); // p3, the last Lenexa address
    layout(r, 'tree-row-address', { y: 360, height: 50 }, 3); // p4, under Topeka
    const line = hostStyle(r, `tree-line-places-${LENEXA}`);
    expect(line.top).toBe(dotCentre(r, LENEXA));
    expect(line.top + line.height).toBeGreaterThanOrEqual(279 + 25); // reaches the last address's centre
    expect(line.top + line.height).toBeLessThanOrEqual(360); // stops above Topeka's address row
    expect(hosts(r.root, `tree-line-places-${LENEXA}`)).toHaveLength(1);
  });

  it('joins the calendar circles by a line with a dot halfway between each pair', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p1']) }));
    layout(r, 'tree-year-p1-2026', { y: 0, height: 44 });
    layout(r, 'tree-year-p1-2021', { y: 45, height: 44 });
    layout(r, 'tree-year-p1-2016', { y: 90, height: 60 }); // a taller last row
    const line = styleOf(find(r, 'tree-year-line-p1'));
    expect(line.position).toBe('absolute');
    expect(line.top).toBe(22); // first circle centre
    expect(line.top + line.height).toBe(120); // last circle centre
    const dot = (n) => { const s = styleOf(find(r, `tree-year-dot-p1-${n}`)); return s.top + s.width / 2; };
    expect(styleOf(find(r, 'tree-year-dot-p1-0')).width).toBe(5);
    expect(dot(0)).toBe((22 + 67) / 2);
    expect(dot(1)).toBe((67 + 120) / 2);
    expect(has(r, 'tree-year-dot-p1-2')).toBe(false); // three rows, two dots
  });

  it('draws no year dots for an address that has one year', () => {
    const r = render(propsFor({ openPlaceIds: new Set(['p3']) }));
    expect(has(r, 'tree-year-p3-2018')).toBe(true);
    expect(has(r, 'tree-year-dot-p3-0')).toBe(false);
  });
});
