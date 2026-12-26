// 092 T006 (FR-008, FR-009, FR-020, FR-021, FR-022, SC-004): the New Friends tree's rows and
// dashed connecting lines. `treeRows(treeData)` gives one row per place in today's order (Education
// places, then Work places), the category on the first place of its kind only, `isLast` on the last.
// `Trunk` is the 14px line under your card; `TreeRow` wraps one place's box with its upright (full
// height, 20 on the last row), its 26px branch and, on the first place of a kind, the category icon.
// Every line is a 2px dashed `react-native-svg` line in the frame's connector colour; never a
// `borderStyle: 'dashed'`. White and Dark.
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import Svg, { Line } from 'react-native-svg';

import { screenStyleColours } from '../../../theme/screenStyleColours';
import { palettes } from '../../../theme/palettes';

let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));

const { treeRows } = require('../treeRows');
const { TreeRow, Trunk } = require('../TreeLines');

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const one = (t, id) => { const found = hosts(t, id); expect(found).toHaveLength(1); return found[0]; };
// The testIDs of a host's drawn children, in drawing order (a composite child counts as its first host).
const firstHost = (n) => (typeof n.type === 'string' ? n : n.children.map((c) => (typeof c === 'string' ? null : firstHost(c))).find(Boolean));
const drawnIds = (node) => node.children.map((c) => firstHost(c)?.props.testID);

const org = (kind, n, friends = 1) => ({
  id: `${kind}:${n}`, name: `${kind} ${n}`, friends: Array.from({ length: friends }, (_, i) => ({ id: `${kind}-${n}-${i}`, name: `F ${i}` })),
});
const treeOf = (schools, jobs) => ({
  user: { name: 'Hamid Naser', avatar: null, birthYear: null },
  categories: [
    ...(schools ? [{ id: 'education', name: 'Education', icon: 'school', organizations: Array.from({ length: schools }, (_, i) => org('education', i)) }] : []),
    ...(jobs ? [{ id: 'work', name: 'Work', icon: 'briefcase', organizations: Array.from({ length: jobs }, (_, i) => org('work', i)) }] : []),
  ],
});

describe('treeRows', () => {
  it('1 school and 0 jobs: one row, the Education icon, last', () => {
    const tree = treeOf(1, 0);
    const rows = treeRows(tree);
    expect(rows).toHaveLength(1);
    expect(rows[0].org).toBe(tree.categories[0].organizations[0]);
    expect(rows[0].category).toMatchObject({ id: 'education', name: 'Education' });
    expect(rows[0].isLast).toBe(true);
  });

  it('0 schools and 1 job: one row, the Work icon, last', () => {
    const tree = treeOf(0, 1);
    const rows = treeRows(tree);
    expect(rows).toHaveLength(1);
    expect(rows[0].org).toBe(tree.categories[0].organizations[0]);
    expect(rows[0].category).toMatchObject({ id: 'work', name: 'Work' });
    expect(rows[0].isLast).toBe(true);
  });

  it('2 and 2: schools then jobs in today\'s order, a category on the first of each kind only', () => {
    const tree = treeOf(2, 2);
    const rows = treeRows(tree);
    expect(rows.map((r) => r.org.id)).toEqual(['education:0', 'education:1', 'work:0', 'work:1']);
    expect(rows.map((r) => r.category?.id ?? null)).toEqual(['education', null, 'work', null]);
    expect(rows.map((r) => r.isLast)).toEqual([false, false, false, true]);
  });

  it('10 and 10: twenty rows, two icons, only the last row is last', () => {
    const rows = treeRows(treeOf(10, 10));
    expect(rows).toHaveLength(20);
    expect(rows.filter((r) => r.category).map((r) => [rows.indexOf(r), r.category.id])).toEqual([[0, 'education'], [10, 'work']]);
    expect(rows.filter((r) => r.isLast)).toEqual([rows[19]]);
    expect(rows.slice(0, 10).every((r) => r.org.id.startsWith('education'))).toBe(true);
    expect(rows.slice(10).every((r) => r.org.id.startsWith('work'))).toBe(true);
  });

  it('no data, or no places: no rows', () => {
    expect(treeRows(null)).toEqual([]);
    expect(treeRows({ user: {}, categories: [] })).toEqual([]);
    expect(treeRows({ user: {}, categories: [{ id: 'work', name: 'Work', organizations: [] }] })).toEqual([]);
  });
});

describe.each(['white', 'dark'])('tree lines (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const panel = () => screenStyleColours(look, mockCover).panel;

  /** The one dashed svg line inside a line element, with its svg. */
  const dashedIn = (node) => {
    const svgs = node.findAll((n) => n.type === Svg);
    expect(svgs).toHaveLength(1);
    const lines = svgs[0].findAll((n) => n.type === Line);
    expect(lines).toHaveLength(1);
    const line = lines[0].props;
    expect(line.stroke).toBe(panel().connector);
    expect(line.strokeWidth).toBe(2);
    expect(line.strokeDasharray).toBeTruthy();
    return { svg: svgs[0].props, line };
  };

  it('the connector colour is c 55% mixed with white in both looks (FR-020)', () => {
    expect(panel().connector).toBe(screenStyleColours('white', mockCover).panel.connector);
  });

  it('trunk: 14 long, 2 wide, at left 35, an upright dashed line', () => {
    const t = mount(<Trunk />);
    const trunk = one(t, 'friends-tree-trunk');
    expect(styleOf(trunk)).toMatchObject({ marginLeft: 35, width: 2, height: 14 });
    const { svg, line } = dashedIn(trunk);
    expect(svg).toMatchObject({ width: 2, height: 14 });
    expect(line).toMatchObject({ x1: 1, x2: 1, y1: 0, y2: 14 });
  });

  it('a row: padding-left 62 and 10 below; the box first, then the lines', () => {
    const t = mount(<TreeRow category={null} isLast={false}><Text testID="box" style={{ color: 'black' }}>box</Text></TreeRow>);
    const row = one(t, 'friends-tree-row');
    expect(styleOf(row)).toMatchObject({ paddingLeft: 62, paddingBottom: 10 });
    expect(drawnIds(row)[0]).toBe('box');
    expect(hosts(t, 'friends-tree-category')).toHaveLength(0);
  });

  it('a row\'s upright: at left 35, the full height of the row including the gap', () => {
    const t = mount(<TreeRow category={null} isLast={false}><Text style={{ color: 'black' }}>box</Text></TreeRow>);
    const upright = one(t, 'friends-tree-upright');
    expect(styleOf(upright)).toMatchObject({ position: 'absolute', left: 35, width: 2, top: 0, bottom: 0 });
    expect(styleOf(upright).height).toBeUndefined();
    expect(upright.props.pointerEvents).toBe('none');
    const { svg, line } = dashedIn(upright);
    // Stretches with the row, so the lines stay joined for a box of any height.
    expect(svg).toMatchObject({ width: 2, height: '100%' });
    expect(line).toMatchObject({ x1: 1, x2: 1, y1: 0, y2: '100%' });
  });

  it('the last row\'s upright: from the top to 20 only', () => {
    const t = mount(<TreeRow category={null} isLast><Text style={{ color: 'black' }}>box</Text></TreeRow>);
    expect(hosts(t, 'friends-tree-upright')).toHaveLength(0);
    const upright = one(t, 'friends-tree-upright-last');
    expect(styleOf(upright)).toMatchObject({ position: 'absolute', left: 35, width: 2, top: 0, height: 20 });
    expect(styleOf(upright).bottom).toBeUndefined();
    const { svg, line } = dashedIn(upright);
    expect(svg).toMatchObject({ width: 2, height: 20 });
    expect(line).toMatchObject({ x1: 1, x2: 1, y1: 0, y2: 20 });
  });

  it.each([false, true])('the branch (last %s): from left 36, 26 long, 19 from the top, touching the box at 62', (isLast) => {
    const t = mount(<TreeRow category={null} isLast={isLast}><Text style={{ color: 'black' }}>box</Text></TreeRow>);
    const branch = one(t, 'friends-tree-branch');
    const s = styleOf(branch);
    expect(s).toMatchObject({ position: 'absolute', left: 36, top: 19, width: 26, height: 2 });
    expect(s.left + s.width).toBe(62);
    expect(branch.props.pointerEvents).toBe('none');
    const { svg, line } = dashedIn(branch);
    expect(svg).toMatchObject({ width: 26, height: 2 });
    expect(line).toMatchObject({ x1: 0, x2: 26, y1: 1, y2: 1 });
  });

  it.each([
    ['education', 'Education', 'icon-graduation-cap'],
    ['work', 'Work', 'icon-briefcase'],
  ])('category %s: a 34 strong circle at left 19 / top 3, 2px white border, 15 white icon, labelled, above the lines', (id, name, iconId) => {
    const t = mount(<TreeRow category={{ id, name }} isLast={false}><Text style={{ color: 'black' }}>box</Text></TreeRow>);
    const icon = one(t, 'friends-tree-category');
    expect(styleOf(icon)).toMatchObject({
      position: 'absolute', left: 19, top: 3, width: 34, height: 34, borderRadius: 17,
      backgroundColor: panel().strong, borderWidth: 2, borderColor: palettes[look].onPrimary,
    });
    expect(icon.props.accessibilityLabel).toBe(name);
    expect(icon.props.accessible).toBe(true);
    const glyph = icon.findAll((n) => n.props.testID === iconId && n.type === Svg);
    expect(glyph).toHaveLength(1);
    expect(glyph[0].props).toMatchObject({ width: 15, height: 15 });
    expect(icon.findAll((n) => n.props.stroke === palettes[look].onPrimary).length).toBeGreaterThan(0);

    // Drawn after (above) the upright and the branch.
    const row = one(t, 'friends-tree-row');
    const ids = drawnIds(row);
    expect(ids.indexOf('friends-tree-category')).toBeGreaterThan(ids.indexOf('friends-tree-upright'));
    expect(ids.indexOf('friends-tree-category')).toBeGreaterThan(ids.indexOf('friends-tree-branch'));
  });

  it('no line is a dashed border: no borderStyle dashed anywhere (FR-021)', () => {
    const t = mount(
      <>
        <Trunk />
        {treeRows(treeOf(2, 2)).map((r) => (
          <TreeRow key={r.org.id} category={r.category} isLast={r.isLast}><Text style={{ color: 'black' }}>{r.org.name}</Text></TreeRow>
        ))}
      </>,
    );
    const all = t.root.findAll((n) => typeof n.type === 'string');
    expect(all.some((n) => styleOf(n).borderStyle === 'dashed')).toBe(false);
    expect(hosts(t, 'friends-tree-row')).toHaveLength(4);
    expect(hosts(t, 'friends-tree-upright')).toHaveLength(3);
    expect(hosts(t, 'friends-tree-upright-last')).toHaveLength(1);
    expect(hosts(t, 'friends-tree-branch')).toHaveLength(4);
    expect(hosts(t, 'friends-tree-category').map((n) => n.props.accessibilityLabel)).toEqual(['Education', 'Work']);
  });
});
