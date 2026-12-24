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

// 079 T035 (research R7): the one role 079 adds, on purpose, for the Places city tray. White reuses
// a White value today's code already draws (#f2f7ff), so White gains no new colour; Dark is chosen
// so the tray, the page, the selected card and the picture paper stay apart and writing reads.
describe('079 placesTray, the Places city tray', () => {
  // eslint-disable-next-line global-require
  const { contrast, parseColour } = require('../testing/lookKit');
  const c = (a, b) => contrast(parseColour(a), parseColour(b));

  it('is #f2f7ff on White and #1f335a on Dark', () => {
    expect(palettes.white.placesTray).toBe('#f2f7ff');
    expect(palettes.dark.placesTray).toBe('#1f335a');
  });

  it('on Dark is at least 1.15:1 from the page, the selected card and the picture paper', () => {
    const d = palettes.dark;
    [d.backgroundBlue, d.surface, d.fillPaperOnPanel].forEach((bg) => {
      expect([bg, c(d.placesTray, bg) >= 1.15]).toEqual([bg, true]);
    });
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
