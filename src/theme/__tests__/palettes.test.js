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
