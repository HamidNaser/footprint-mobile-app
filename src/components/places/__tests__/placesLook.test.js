/**
 * 077 T044 -- the approved Places look on the phone (FR-029, FR-030, FR-005, FR-026, FR-027).
 *
 * The look: the Everyone / Family / Friends chips are a soft segmented switch (a soft tinted
 * track, a white selected pill); the country / state / city rows are flat and tinted by level;
 * year rows are separated by hairlines; the selected place has an outline; weights are softer.
 * Only the look changes, every tap is as before.
 *
 * 079 T031 changes this look (FR-005, FR-006, FR-010, FR-019): no lines at all -- no outline on the
 * selected place, no line beside the years, no hairline between them. The selected place is a
 * white card with a soft shadow in the cover colour that holds its years; each year is a soft
 * rounded bar. Every colour is still a palette role, and all writing reads at 4.5:1 or better on
 * both White and Dark.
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
import { View } from 'react-native';
import { renderLook, unmountAll, scan, unreadable, contrast, parseColour } from '../../../theme/testing/lookKit';
import { relativeLuminance } from '../../../theme/journalLook';
import { palettes } from '../../../theme/palettes';
import PlacesAudienceSwitch, { PLACE_FILTERS } from '../PlacesAudienceSwitch';
import PlaceCard, { PlaceTray } from '../PlaceCard';
import PlaceGroupHeader from '../PlaceGroupHeader';
import { placesColours } from '../placesTheme';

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

// 079 T034: was "077 T044 rows are flat and tinted by level (FR-030)". 079 FR-003 and FR-019 make
// the level rows flat with no tint of their own (and no tinted plate under the arrow): levels are
// nested by indent only.
describe('079 T034 level rows are flat, nested by indent only (FR-003, FR-019)', () => {
  const rows = () => (
    <>
      <PlaceGroupHeader testID="g0" name="United States" count={70} level={0} type="country" onPress={() => {}} />
      <PlaceGroupHeader testID="g1" name="Kansas" count={54} level={1} type="state" onPress={() => {}} />
      <PlaceGroupHeader testID="g2" name="Lenexa" count={39} level={2} type="city" onPress={() => {}} />
    </>
  );

  it.each(LOOKS)('%s: no border, no fill on the row or under its arrow, each level indented under its parent', async (look) => {
    const tree = await renderLook(rows(), look);
    const noFill = (s) => expect(s.backgroundColor === undefined || s.backgroundColor === 'transparent').toBe(true);
    const [s0, s1, s2] = ['g0', 'g1', 'g2'].map((id) => flat(host(tree, id)));
    [s0, s1, s2].forEach((s) => { expect(s.borderWidth || 0).toBe(0); noFill(s); });
    ['g0', 'g1', 'g2'].forEach((id) => noFill(flat(host(tree, `${id}-marker`))));
    const indent = (s) => s.marginLeft || 0;
    expect(indent(s1)).toBeGreaterThan(indent(s0));
    expect(indent(s2)).toBeGreaterThan(indent(s1));
  });

  it('names are softer: no level is drawn bold (700)', async () => {
    const tree = await renderLook(rows(), 'white');
    const weights = tree.root.findAll((n) => n.type === 'Text').map((n) => flat(n).fontWeight).filter(Boolean);
    expect(weights.length).toBeGreaterThan(0);
    weights.forEach((w) => expect(['700', '800', '900', 'bold']).not.toContain(w));
  });
});

describe('079 T031 the place card and its year rows: a white card, soft bars, no lines (FR-005, FR-006, FR-019)', () => {
  const card = (isSelected) => (
    <PlaceCard node={node} isSelected={isSelected} onPress={() => {}} onYearPress={() => {}} />
  );

  // 079: was "the selected place has a primary outline on its own surface; others a soft edge"
  // (077 FR-030). The outline is gone: the selected place is a white card with a soft shadow.
  it.each(LOOKS)('%s: the selected place is a surface card with a soft shadow in the cover colour, no outline', async (look) => {
    const p = palettes[look];
    const tree = await renderLook(card(true), look);
    const wrap = flat(host(tree, 'place-card-selected-p1'));
    expect(wrap.backgroundColor).toBe(p.surface);
    expect(wrap.borderRadius).toBeGreaterThan(0);
    expect(wrap.shadowColor).toBe(p.primary);
    expect(wrap.shadowOpacity).toBeGreaterThan(0);
    expect(wrap.shadowOpacity).toBeLessThanOrEqual(0.25);
    expect(wrap.elevation).toBeGreaterThan(0);
    const on = flat(host(tree, 'place-card-p1'));
    expect(on.borderWidth || 0).toBe(0);
    const off = flat(host(await renderLook(card(false), look), 'place-card-p1'));
    expect(off.borderWidth || 0).toBe(0);
    expect(off.shadowOpacity || 0).toBe(0);
  });

  // 079: was "one row per year, hairlines between them and none under the last" (077 FR-030).
  it.each(LOOKS)('%s: each year is a soft rounded bar in the light tint, with no line between years', async (look) => {
    const p = palettes[look];
    const tree = await renderLook(card(true), look);
    const rows = [2026, 2025, 2024].map((y) => flat(host(tree, `place-year-p1-${y}`)));
    rows.forEach((s) => {
      expect(s.backgroundColor).toBe(p.placesTint);
      expect(s.borderRadius).toBeGreaterThan(0);
      Object.keys(s).filter((k) => /^border.*Width$/.test(k)).forEach((k) => expect([k, s[k]]).toEqual([k, 0]));
    });
    const list = flat(host(tree, 'place-years-p1'));
    Object.keys(list).filter((k) => /^border/.test(k) && k !== 'borderRadius').forEach((k) => expect([k, list[k]]).toEqual([k, 0]));
  });

  it('a year row tap still passes that year; a card tap still passes the whole place', async () => {
    const onPress = jest.fn();
    const onYearPress = jest.fn();
    const tree = await renderLook(<PlaceCard node={node} isSelected onPress={onPress} onYearPress={onYearPress} />, 'white');
    const press = (id) => tree.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];
    await act(async () => press('place-year-p1-2025').props.onPress());
    await act(async () => press('place-card-p1').props.onPress());
    expect(onYearPress).toHaveBeenCalledWith(node.place, 2025);
    expect(onPress).toHaveBeenCalledWith(node.place);
  });
});

describe("079 T034 an open city's places sit in one soft tray; the thumbnail rounds more (FR-003, FR-020)", () => {
  const tray = () => (
    <PlaceTray testID="tray" inset={20}>
      <PlaceCard node={node} isSelected onPress={() => {}} onYearPress={() => {}} />
      <PlaceCard node={{ ...node, key: 'p:p2', place: { ...node.place, id: 'p2' } }} onPress={() => {}} onYearPress={() => {}} />
    </PlaceTray>
  );

  it.each(LOOKS)('%s: the tray is one rounded shape, lighter than the panel it sits on, with no line', async (look) => {
    const p = palettes[look];
    const tree = await renderLook(tray(), look);
    const t = host(tree, 'tray');
    const s = flat(t);
    expect(s.borderRadius).toBeGreaterThan(0);
    Object.keys(s).filter((k) => /^border.*Width$/.test(k)).forEach((k) => expect([k, s[k]]).toEqual([k, 0]));
    expect(typeof s.backgroundColor).toBe('string');
    // A lighter shape on the panel's own colour (the phone panel is drawn on backgroundBlue).
    expect(relativeLuminance(s.backgroundColor)).toBeGreaterThan(relativeLuminance(p.backgroundBlue));
    // It holds both places, and takes the indent of the city it belongs to.
    expect(t.findAll((n) => n.props.testID === 'place-card-p1').length).toBeGreaterThan(0);
    expect(t.findAll((n) => n.props.testID === 'place-card-p2').length).toBeGreaterThan(0);
    expect(s.marginLeft).toBe(20);
  });

  it("the place thumbnail is rounded more than 077's 12", async () => {
    const tree = await renderLook(<PlaceCard node={node} onPress={() => {}} onYearPress={() => {}} />, 'white');
    expect(flat(host(tree, 'place-card-photo-p1')).borderRadius).toBeGreaterThan(12);
  });
});

// 079 T035 (FR-008, FR-009, FR-010, research R7): the phone's colours for the calm look are
// palette roles (one role, placesTray, is added for the tray). 079 final-review fix: the tray is the
// only grouping cue once the lines are gone (FR-003, FR-019), so in BOTH looks the order is the
// prototype's -- panel < tray <= selected card in lightness -- with the tray at least MIN_TRAY:1
// from the panel (the old White tray, 1.02:1, failed this). The selected card stands out from the
// tray by its colour on Dark and by its soft shadow on White, where the tray is white like the card.
const MIN_TRAY = 1.08;
const lumOf = (colour) => { const [r, g, b] = parseColour(colour); return relativeLuminance({ r, g, b }); };
describe('079 T035 phone colours: the tray, the selected card and the panel are three shapes in both looks', () => {
  const tray = () => (
    <PlaceTray testID="tray">
      <PlaceCard node={node} isSelected onPress={() => {}} onYearPress={() => {}} />
    </PlaceTray>
  );

  it.each(LOOKS)('%s: panel < tray <= selected card in lightness, the tray visibly off the panel, a palette role', async (look) => {
    const p = palettes[look];
    const tree = await renderLook(tray(), look);
    const trayFill = String(flat(host(tree, 'tray')).backgroundColor).toLowerCase();
    const cardFill = String(flat(host(tree, 'place-card-selected-p1')).backgroundColor).toLowerCase();
    expect(Object.values(p).map((c) => String(c).toLowerCase())).toContain(trayFill);
    expect(lumOf(p.backgroundBlue)).toBeLessThan(lumOf(trayFill));
    expect(lumOf(trayFill)).toBeLessThanOrEqual(lumOf(cardFill));
    expect(contrast(parseColour(trayFill), parseColour(p.backgroundBlue))).toBeGreaterThanOrEqual(MIN_TRAY);
    // On Dark a shadow barely shows, so the selected card must stand out from the tray by its colour.
    if (look === 'dark') {
      expect(contrast(parseColour(cardFill), parseColour(trayFill))).toBeGreaterThanOrEqual(MIN_TRAY);
    }
  });

  it.each(LOOKS)('%s: the selected card keeps a visible soft shadow on the tray (on White it is what marks the card)', async (look) => {
    const tree = await renderLook(tray(), look);
    const s = flat(host(tree, 'place-card-selected-p1'));
    expect(s.shadowColor).toBeTruthy();
    expect(s.shadowOpacity).toBeGreaterThan(0);
    expect(s.shadowRadius).toBeGreaterThan(0);
    expect(s.elevation).toBeGreaterThan(0);
  });

  it.each(LOOKS)("%s: the panel's own background is not changed (FR-008)", (look) => {
    expect(placesColours(palettes[look]).BACKGROUND_COLOR).toBe(palettes[look].backgroundBlue);
  });
});

describe('079 T031 no lines anywhere in the panel (FR-019)', () => {
  const panel = () => (
    <>
      <PlacesAudienceSwitch value="family" onChange={() => {}} />
      <PlaceGroupHeader testID="g0" name="United States" countryCode="US" count={70} level={0} type="country" onPress={() => {}} expanded />
      <PlaceGroupHeader testID="g1" name="Kansas" count={54} level={1} type="state" onPress={() => {}} />
      <PlaceGroupHeader testID="g2" name="Lenexa" count={39} level={2} type="city" onPress={() => {}} />
      <PlaceTray testID="tray">
        <PlaceCard node={node} isSelected onPress={() => {}} onYearPress={() => {}} />
        <PlaceCard node={{ ...node, key: 'p:p2', place: { ...node.place, id: 'p2' } }} onPress={() => {}} onYearPress={() => {}} />
      </PlaceTray>
    </>
  );

  it.each(LOOKS)('%s: nothing drawn has a border width (no outline, no side line, no hairline)', async (look) => {
    const tree = await renderLook(panel(), look);
    const lines = [];
    tree.root.findAll((n) => typeof n.type === 'string').forEach((n) => {
      Object.entries(flat(n)).forEach(([k, v]) => {
        if (/^border.*Width$/.test(k) && v) lines.push(`${n.props.testID || n.type} ${k}: ${v}`);
      });
    });
    expect(lines).toEqual([]);
  });

  it('the panel components spell no side line, border width or hairline in their source', () => {
    const SRC = path.resolve(__dirname, '..');
    ['PlaceCard.js', 'PlaceGroupHeader.js', 'PlacesAudienceSwitch.js'].forEach((file) => {
      const src = fs.readFileSync(path.join(SRC, file), 'utf8');
      expect([file, src.match(/borderLeft\w*|border\w*Width|hairlineWidth/g)]).toEqual([file, null]);
    });
  });
});

describe('079 T031 all writing on the panel reads at 4.5:1 (FR-010)', () => {
  const panel = (look) => (
    // The Places screen draws the list on its own page colour (BACKGROUND_COLOR = backgroundBlue).
    <View style={{ backgroundColor: palettes[look].backgroundBlue }}>
      <PlacesAudienceSwitch value="family" onChange={() => {}} />
      <PlaceGroupHeader testID="g0" name="United States" countryCode="US" count={70} level={0} type="country" onPress={() => {}} expanded />
      <PlaceGroupHeader testID="g1" name="Kansas" count={54} level={1} type="state" onPress={() => {}} />
      <PlaceGroupHeader testID="g2" name="Lenexa" count={39} level={2} type="city" onPress={() => {}} />
      {/* 079 T034: the places sit in the city's tray, so their writing is read against the tray. */}
      <PlaceTray testID="tray">
        <PlaceCard node={{ ...node, contributors: { shown: node.contributors.shown, total: 9 } }} isSelected onPress={() => {}} onYearPress={() => {}} />
        <PlaceCard node={{ ...node, key: 'p:p2', place: { ...node.place, id: 'p2' } }} onPress={() => {}} onYearPress={() => {}} />
      </PlaceTray>
    </View>
  );

  it.each(LOOKS)('%s: every text is at least 4.5:1 against what is behind it, "+N" included', async (look) => {
    const found = scan(await renderLook(panel(look), look), look);
    expect(found.texts.map((t) => t.text)).toEqual(expect.arrayContaining(['11759 Monrovia St', '16 memories', '2025', '+7']));
    expect(unreadable({ ...found, icons: [], inputs: [] }, 4.5)).toEqual([]);
  });
});

describe('077 T044 every colour comes from the look palette (FR-029)', () => {
  const panel = (value) => (
    <>
      <PlacesAudienceSwitch value={value} onChange={() => {}} />
      <PlaceGroupHeader testID="g0" name="United States" count={70} level={0} type="country" onPress={() => {}} expanded />
      <PlaceGroupHeader testID="g1" name="Kansas" count={54} level={1} type="state" onPress={() => {}} />
      <PlaceGroupHeader testID="g2" name="Lenexa" count={39} level={2} type="city" onPress={() => {}} />
      <PlaceTray testID="tray">
        <PlaceCard node={node} isSelected onPress={() => {}} onYearPress={() => {}} />
      </PlaceTray>
    </>
  );

  it.each(LOOKS)('%s: nothing is drawn in a colour outside the palette', async (look) => {
    expect(notFromPalette(await renderLook(panel('friends'), look), look)).toEqual([]);
  });

  it('the two palettes draw the switch, the pill and the row writing differently (the look follows the palette)', async () => {
    const pick = async (look) => {
      const tree = await renderLook(panel('everyone'), look);
      return [
        flat(host(tree, 'places-audience-switch')).backgroundColor,
        flat(host(tree, 'places-filter-everyone')).backgroundColor,
        // 079 T034: the level rows have no fill now; their writing follows the palette.
        flat(host(tree, 'g0').findAll((n) => n.type === 'Text')[0]).color,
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
