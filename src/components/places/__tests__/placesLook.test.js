/**
 * 077 T044 -- the approved Places look on the phone (FR-029, FR-030, FR-005, FR-026, FR-027).
 *
 * The look: the Everyone / Family / Friends chips are a soft segmented switch (a soft tinted
 * track, a white selected pill); the country / state / city rows are flat and tinted by level;
 * year rows are separated by hairlines; the selected place has an outline; weights are softer.
 * Only the look changes, every tap is as before.
 *
 * FR-029: every colour comes from the look palette the phone is on (`useLook`), never a fixed
 * pink or blue. The phone has two palettes (White and Dark); each test renders under both and
 * checks the drawn colours are that palette's own role values -- so a palette change repaints the
 * panel, and a colour written into a component would fail.
 *
 * FR-027: the switch is the Places screen's own. The Timeline screen keeps its own mode switch and
 * never reads the Places look.
 */
jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../../../theme/testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});

jest.mock('../../media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props) => ReactLib.createElement(View, { testID: 'derivative-image', style: props.style }) };
});

import fs from 'fs';
import path from 'path';
import React from 'react';
import { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { renderLook, unmountAll } from '../../../theme/testing/lookKit';
import { palettes } from '../../../theme/palettes';
import PlacesAudienceSwitch, { PLACE_FILTERS } from '../PlacesAudienceSwitch';
import PlaceCard from '../PlaceCard';
import PlaceGroupHeader from '../PlaceGroupHeader';

global.IS_REACT_ACT_ENVIRONMENT = true;

afterEach(unmountAll);

const LOOKS = ['white', 'dark'];

/** A host node's flattened style. */
const flat = (node) => StyleSheet.flatten(node.props.style) || {};
/** The host (string-typed) node with this testID. */
const host = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];

/** Every colour the tree draws: style colour props and icon colours. */
function coloursDrawn(tree) {
  const out = [];
  tree.root.findAll((n) => typeof n.type === 'string').forEach((n) => {
    const style = flat(n);
    Object.entries(style).forEach(([key, value]) => {
      if (/colou?r$/i.test(key) && value != null) out.push({ key, value, id: n.props.testID || n.type });
    });
    if (n.type === 'Icon' && n.props.color != null) out.push({ key: 'icon', value: n.props.color, id: n.props.name });
  });
  return out;
}

/** Colours that are not a value of the palette in force (FR-029: no fixed colour). */
function notFromPalette(tree, look) {
  const allowed = new Set(Object.values(palettes[look]).map((c) => String(c).toLowerCase()));
  allowed.add('transparent');
  return coloursDrawn(tree).filter(({ value }) => !allowed.has(String(value).toLowerCase()));
}

const face = (n) => `https://example.test/avatars/${n}.jpg`;
const person = (userId, name) => ({ userId, name, avatar: face(userId), memoryCount: 1, relations: ['family'] });
const node = {
  kind: 'place',
  key: 'p:p1',
  place: { id: 'p1', name: '11759 Monrovia St', years: [] },
  count: 16,
  years: [
    { year: 2026, count: 1, people: [person('o', 'Omar')] },
    { year: 2025, count: 3, people: [person('h', 'Hana'), person('l', 'Lina')] },
    { year: 2024, count: 1, people: [person('s', 'Sami')] },
  ],
  contributors: { shown: [person('h', 'Hana'), person('s', 'Sami')], total: 2 },
  photos: [{ type: 'drawing', drawing: 'house' }],
};

describe('077 T044 the chips are a soft segmented switch (FR-030)', () => {
  it.each(LOOKS)('%s: a soft track, a white pill under the selected chip, the others on the track', async (look) => {
    const p = palettes[look];
    const tree = await renderLook(<PlacesAudienceSwitch value="family" onChange={() => {}} />, look);

    expect(flat(host(tree, 'places-audience-switch')).backgroundColor).toBe(p.placesTint);
    const selected = flat(host(tree, 'places-filter-family'));
    // The pill is the panel's own surface: white on White; on Dark a panel that still shows on the tinted track.
    expect(selected.backgroundColor).toBe(p.surface);
    ['everyone', 'friends'].forEach((id) => {
      const bg = flat(host(tree, `places-filter-${id}`)).backgroundColor;
      expect(bg === undefined || bg === 'transparent').toBe(true);
    });
  });

  it('the selected chip reads in the primary text colour, the others muted; weights are soft', async () => {
    const p = palettes.white;
    const tree = await renderLook(<PlacesAudienceSwitch value="everyone" onChange={() => {}} />, 'white');
    const label = (id) => flat(host(tree, `places-filter-${id}`).findAll((n) => n.type === 'Text')[0]);
    expect(label('everyone').color).toBe(p.primaryText);
    expect(label('family').color).toBe(p.textSecondary);
    ['everyone', 'family'].forEach((id) => expect(['400', '500', '600']).toContain(label(id).fontWeight));
  });

  it('keeps the three chips and what a tap does (only the look changes)', async () => {
    const onChange = jest.fn();
    const tree = await renderLook(<PlacesAudienceSwitch value="everyone" onChange={onChange} />, 'white');
    expect(PLACE_FILTERS.map((f) => f.label)).toEqual(['Everyone', 'Family', 'Friends']);
    const friends = tree.root.findAll((n) => n.props.testID === 'places-filter-friends' && typeof n.props.onPress === 'function')[0];
    await act(async () => friends.props.onPress());
    expect(onChange).toHaveBeenCalledWith('friends');
    expect(host(tree, 'places-filter-everyone').props.accessibilityState).toEqual({ selected: true });
    expect(host(tree, 'places-filter-friends').props.accessibilityState).toEqual({ selected: false });
  });
});

describe('077 T044 rows are flat and tinted by level (FR-030)', () => {
  const rows = () => (
    <>
      <PlaceGroupHeader testID="g0" name="United States" count={70} level={0} type="country" onPress={() => {}} />
      <PlaceGroupHeader testID="g1" name="Kansas" count={54} level={1} type="state" onPress={() => {}} />
      <PlaceGroupHeader testID="g2" name="Lenexa" count={39} level={2} type="city" onPress={() => {}} />
    </>
  );

  it.each(LOOKS)('%s: no border, a palette tint per level', async (look) => {
    const p = palettes[look];
    const tree = await renderLook(rows(), look);
    const [s0, s1, s2] = ['g0', 'g1', 'g2'].map((id) => flat(host(tree, id)));
    [s0, s1, s2].forEach((s) => expect(s.borderWidth || 0).toBe(0));
    expect(s0.backgroundColor).toBe(p.primaryTint);
    expect(s1.backgroundColor).toBe(p.primaryTintSoft);
    expect(s2.backgroundColor).toBe(p.selectedTint);
  });

  it('names are softer: no level is drawn bold (700)', async () => {
    const tree = await renderLook(rows(), 'white');
    const weights = tree.root.findAll((n) => n.type === 'Text').map((n) => flat(n).fontWeight).filter(Boolean);
    expect(weights.length).toBeGreaterThan(0);
    weights.forEach((w) => expect(['700', '800', '900', 'bold']).not.toContain(w));
  });
});

describe('077 T044 the place card and its year rows (FR-030, FR-005)', () => {
  const card = (isSelected) => (
    <PlaceCard node={node} isSelected={isSelected} onPress={() => {}} onYearPress={() => {}} />
  );

  it.each(LOOKS)('%s: the selected place has a primary outline on its own surface; others a soft edge', async (look) => {
    const p = palettes[look];
    const on = flat(host(await renderLook(card(true), look), 'place-card-p1'));
    expect(on.borderColor).toBe(p.primary);
    expect(on.backgroundColor).toBe(p.surface);
    const off = flat(host(await renderLook(card(false), look), 'place-card-p1'));
    expect(off.borderColor).toBe(p.primaryWash);
    expect(off.borderColor).not.toBe(on.borderColor);
  });

  it.each(LOOKS)('%s: one row per year, hairlines between them and none under the last', async (look) => {
    const p = palettes[look];
    const tree = await renderLook(card(false), look);
    const rows = [2026, 2025, 2024].map((y) => flat(host(tree, `place-year-p1-${y}`)));
    rows.slice(0, -1).forEach((s) => {
      expect(s.borderBottomWidth).toBeGreaterThan(0);
      expect(s.borderBottomWidth).toBeLessThanOrEqual(1);
      expect(s.borderBottomColor).toBe(p.primaryWash);
    });
    expect(rows[2].borderBottomWidth || 0).toBe(0);
  });

  it('a year row tap still passes that year; a card tap still passes the whole place', async () => {
    const onPress = jest.fn();
    const onYearPress = jest.fn();
    const tree = await renderLook(<PlaceCard node={node} onPress={onPress} onYearPress={onYearPress} />, 'white');
    const press = (id) => tree.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];
    await act(async () => press('place-year-p1-2025').props.onPress());
    await act(async () => press('place-card-p1').props.onPress());
    expect(onYearPress).toHaveBeenCalledWith(node.place, 2025);
    expect(onPress).toHaveBeenCalledWith(node.place);
  });
});

describe('077 T044 every colour comes from the look palette (FR-029)', () => {
  const panel = (value) => (
    <>
      <PlacesAudienceSwitch value={value} onChange={() => {}} />
      <PlaceGroupHeader testID="g0" name="United States" count={70} level={0} type="country" onPress={() => {}} expanded />
      <PlaceGroupHeader testID="g1" name="Kansas" count={54} level={1} type="state" onPress={() => {}} />
      <PlaceGroupHeader testID="g2" name="Lenexa" count={39} level={2} type="city" onPress={() => {}} />
      <PlaceCard node={node} isSelected onPress={() => {}} onYearPress={() => {}} />
    </>
  );

  it.each(LOOKS)('%s: nothing is drawn in a colour outside the palette', async (look) => {
    expect(notFromPalette(await renderLook(panel('friends'), look), look)).toEqual([]);
  });

  it('the two palettes draw the switch, rows and outline differently (the look follows the palette)', async () => {
    const pick = async (look) => {
      const tree = await renderLook(panel('everyone'), look);
      return [
        flat(host(tree, 'places-audience-switch')).backgroundColor,
        flat(host(tree, 'places-filter-everyone')).backgroundColor,
        flat(host(tree, 'g0')).backgroundColor,
      ];
    };
    const white = await pick('white');
    const dark = await pick('dark');
    white.forEach((c, i) => expect(c).not.toBe(dark[i]));
  });
});

describe('077 T044 the Timeline screen is unchanged (FR-027)', () => {
  const SRC = path.resolve(__dirname, '../../..');
  const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');
  const timelineFiles = () => {
    const out = ['screens/TimelineScreen.js'];
    const walk = (dir) => fs.readdirSync(path.join(SRC, dir), { withFileTypes: true }).forEach((e) => {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) { if (e.name !== '__tests__') walk(rel); } else if (/\.js$/.test(e.name)) out.push(rel);
    });
    walk('components/timeline');
    return out;
  };

  it('no Timeline file reads the Places switch or the Places look', () => {
    const files = timelineFiles();
    expect(files.length).toBeGreaterThan(10);
    files.forEach((rel) => {
      expect([rel, /PlacesAudienceSwitch|components\/places\/|placesTheme/.test(read(rel))]).toEqual([rel, false]);
    });
  });

  it('the Places switch is used by the Places screen only', () => {
    const users = [];
    const walk = (dir) => fs.readdirSync(path.join(SRC, dir), { withFileTypes: true }).forEach((e) => {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) { if (e.name !== '__tests__' && e.name !== 'assets') walk(rel); } else if (/\.js$/.test(e.name)
        && rel !== 'components/places/PlacesAudienceSwitch.js' && /PlacesAudienceSwitch/.test(read(rel))) users.push(rel);
    });
    ['screens', 'components', 'navigation'].forEach(walk);
    expect(users.sort()).toEqual(['screens/PlacesScreen.js']);
  });

  it("Timeline's own mode switch keeps its look: a dark track and its own selected segment", () => {
    // The styles of TimelineScreen's ModeSwitch, as they were before 077. A change here is a
    // change to the Timeline screen, which 077 must not make.
    const source = read('screens/TimelineScreen.js');
    const block = (name) => {
      const m = source.match(new RegExp(`\\n  ${name}: \\{([^}]*)\\}`));
      return m ? m[1].replace(/\s+/g, ' ').replace(/,\s*$/, '').trim() : null;
    };
    expect({
      modeSwitch: block('modeSwitch'),
      modeOption: block('modeOption'),
      modeOptionSelected: block('modeOptionSelected'),
      modeText: block('modeText'),
      modeTextSelected: block('modeTextSelected'),
    }).toEqual({
      modeSwitch: "flexDirection: 'row', marginHorizontal: 18, marginTop: 12, padding: 3, borderRadius: 10, backgroundColor: p.timelinePanel",
      modeOption: "flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center'",
      modeOptionSelected: 'backgroundColor: p.primary',
      modeText: "color: p.timelineMuted, fontSize: 13, fontWeight: '700'",
      modeTextSelected: 'color: p.onPrimary',
    });
  });
});
