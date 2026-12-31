// 059 T001: the two looks are defined in one place (FR-013) and share one set of
// role names, so a screen never needs to know which look it is on and a third
// palette can be added later. Every role must hold a real colour.
import { palettes, roles } from '../palettes';

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGB = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+|1\.0+)\s*)?\)$/;
const NAMED = new Set(['white', 'black', 'transparent']);

function isColour(value) {
  return typeof value === 'string' && (HEX.test(value) || RGB.test(value) || NAMED.has(value));
}

describe('palettes', () => {
  it('defines a White and a Dark look', () => {
    expect(palettes).toBeDefined();
    expect(typeof palettes.white).toBe('object');
    expect(typeof palettes.dark).toBe('object');
  });

  it('gives White and Dark exactly the same role names', () => {
    expect(Object.keys(palettes.dark).sort()).toEqual(Object.keys(palettes.white).sort());
  });

  it('lists every role once, matching the palettes', () => {
    expect(new Set(roles).size).toBe(roles.length);
    expect([...roles].sort()).toEqual(Object.keys(palettes.white).sort());
  });

  it('has the core roles the data model names', () => {
    for (const role of ['background', 'surface', 'card', 'text', 'textMuted', 'line', 'primary', 'onPrimary', 'warning', 'danger', 'overlay']) {
      expect(roles).toContain(role);
    }
  });

  it.each(['white', 'dark'])('gives every role in %s a valid colour', (look) => {
    const bad = Object.entries(palettes[look]).filter(([, v]) => !isColour(v));
    expect(bad).toEqual([]);
  });

  it('is frozen so no screen can change a look by accident', () => {
    expect(Object.isFrozen(palettes.white)).toBe(true);
    expect(Object.isFrozen(palettes.dark)).toBe(true);
  });
});

// 079 T035 (research R7): the one role 079 adds, on purpose, for the Places city tray.
// 079 final-review fix: once the lines are gone the tray is the only grouping cue (FR-003, FR-019),
// so in BOTH looks it must sit visibly between the panel and the selected card in lightness, as in
// the prototype: panel < tray <= selected card. White reuses #ffffff (`surface`), the lightest a
// shape can be on the #f0f4ff panel; there the white selected card is marked by its soft shadow.
// Dark reuses #0f1d33 from the Timeline's dark blue family, between the page and `surface`.
// MIN_TRAY: the Dark page and `surface` are only 1.21:1 apart and White's lightest possible tray is
// 1.10:1 from its panel, so ~1.10 is the most either look can give on each side; 1.08 asks nearly
// that and fails the old White tray (#f2f7ff, 1.02:1 on the panel, effectively invisible).
describe('079 placesTray, the Places city tray', () => {
  // eslint-disable-next-line global-require
  const { contrast, parseColour } = require('../testing/lookKit');
  // eslint-disable-next-line global-require
  const { relativeLuminance } = require('../journalLook');
  const c = (a, b) => contrast(parseColour(a), parseColour(b));
  const L = (x) => { const [r, g, b] = parseColour(x); return relativeLuminance({ r, g, b }); };
  const MIN_TRAY = 1.08;

  it('is #ffffff on White and #0f1d33 on Dark', () => {
    expect(palettes.white.placesTray).toBe('#ffffff');
    expect(palettes.dark.placesTray).toBe('#0f1d33');
  });

  it.each(['white', 'dark'])('on %s is lighter than the panel and no lighter than the selected card', (look) => {
    const p = palettes[look];
    expect([look, L(p.backgroundBlue) < L(p.placesTray), L(p.placesTray) <= L(p.surface)]).toEqual([look, true, true]);
  });

  it.each(['white', 'dark'])(`on %s stands at least ${MIN_TRAY}:1 from the panel`, (look) => {
    const p = palettes[look];
    expect([look, c(p.placesTray, p.backgroundBlue) >= MIN_TRAY]).toEqual([look, true]);
  });

  it(`on Dark the selected card (surface) stands at least ${MIN_TRAY}:1 from the tray by its colour`, () => {
    const d = palettes.dark;
    expect(c(d.surface, d.placesTray)).toBeGreaterThanOrEqual(MIN_TRAY);
  });

  it.each(['white', 'dark'])('on %s keeps the picture paper at least 1.15:1 from the tray', (look) => {
    const p = palettes[look];
    expect(c(p.fillPaperOnPanel, p.placesTray)).toBeGreaterThanOrEqual(1.15);
  });

  it.each(['white', 'dark'])('on %s keeps the Places writing at 4.5:1 or better', (look) => {
    const p = palettes[look];
    [p.text, p.textSecondary, p.primaryText].forEach((fg) => {
      expect([fg, c(fg, p.placesTray) >= 4.5]).toEqual([fg, true]);
    });
  });
});

describe('White covers today\'s colours (T003 inventory)', () => {
  // eslint-disable-next-line global-require
  const { normaliseColour } = require('../../../scripts/colourBaseline');
  // eslint-disable-next-line global-require
  const baseline = require('./whiteBaseline.json');

  // "Today's colours" are the literals in `files` plus the library defaults a file drew without
  // a literal (`implicit`: React Navigation's DefaultTheme behind AppNavigator, T009).
  const todays = () => [
    ...Object.values(baseline.files).flat(),
    ...Object.values(baseline.implicit || {}).flatMap((entry) => entry.colours),
  ];

  it('has a role for every distinct colour in the release/1.0 baseline', () => {
    const whites = new Set(Object.values(palettes.white).map(normaliseColour));
    const missing = [...new Set(todays())].filter((c) => !whites.has(c));
    expect(missing).toEqual([]);
  });

  // A new White value must come from regenerating the baseline (scripts/colourBaseline.js), never
  // from relaxing this assertion. React Native default surfaces and the `dynamic` colours are the
  // expected cases.
  it('holds no White value that today\'s code does not use', () => {
    const used = new Set(todays());
    // `placeholderSystem`'s White value is iOS's own default hint colour, kept only so the role has a value. It is
    // never drawn on White (`placeholderColour` returns undefined there, each platform keeps its own default), so
    // no file's baseline holds it; lookKit's afterEach fails any White render that draws it.
    const neverDrawnOnWhite = ['placeholderSystem'];
    const extra = Object.entries(palettes.white).filter(([role]) => !neverDrawnOnWhite.includes(role))
      .map(([, v]) => normaliseColour(v)).filter((c) => !used.has(c));
    expect(extra).toEqual([]);
  });
});
