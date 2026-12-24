/**
 * 078 T008: household colours on the phone (FR-008, FR-019, SC-001).
 *
 * The base is the phone's own primary blue, `palette.primary` (#4361ee on both looks). The step
 * table and the algorithm are the web's (`householdColours.js` there), so the same base gives the
 * same colours on both.
 */
import { householdColour, householdTint, householdTintWriting, HOUSEHOLD_HUE_STEPS } from '../householdColours';
import { white, dark } from '../palettes';
import { contrastRatio, parseColour } from '../journalLook';

const BASE = white.primary;
const LOOKS = { White: white, Dark: dark };
const hue = (hex) => {
  const { r, g, b } = parseColour(hex);
  const [R, G, B] = [r, g, b].map((v) => v / 255);
  const max = Math.max(R, G, B);
  const d = max - Math.min(R, G, B);
  if (d === 0) return 0;
  let h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return (h * 60 + 360) % 360;
};
const turn = (a, b) => ((((hue(b) - hue(a)) % 360) + 540) % 360) - 180;

describe('household colours (078 T008)', () => {
  it('uses the step table 0, 42, -42, 84, -84, 126', () => {
    expect(HOUSEHOLD_HUE_STEPS).toEqual([0, 42, -42, 84, -84, 126]);
  });

  it('the phone primary is the base', () => {
    expect(BASE).toBe('#4361ee');
    expect(dark.primary).toBe(BASE);
  });

  it('on Dark, the first household is the base itself (already 4.5 to 1 against white writing)', () => {
    expect(contrastRatio('#ffffff', BASE)).toBeGreaterThanOrEqual(4.5);
    expect(householdColour(BASE, 0, dark.surface)).toBe(BASE);
  });

  it('matches the web, value for value, on a white surface (cross-app golden values)', () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => householdColour('#4361ee', i, '#ffffff'))).toEqual(
      ['#405de4', '#903edb', '#247581', '#b53398', '#217746', '#c33742'],
    );
  });

  it('falls back to the White primary for an unreadable base', () => {
    expect(householdColour('nonsense', 0, '#ffffff')).toBe(householdColour(BASE, 0, '#ffffff'));
    expect(householdTint(null, '#ffffff')).toBe(householdTint(BASE, '#ffffff'));
  });

  it('Dark ruling (FR-019): writing on a tint is the look text colour, never the household colour', () => {
    const c = householdColour(BASE, 2, dark.surface);
    expect(householdTintWriting(c, dark)).toBe(dark.text);
    expect(householdTintWriting(c, dark)).not.toBe(c);
    for (let i = 0; i < 12; i += 1) {
      const col = householdColour(BASE, i, dark.surface);
      expect(contrastRatio(householdTintWriting(col, dark), householdTint(col, dark.surface))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('on White, the writing on a tint is the household colour itself', () => {
    const c = householdColour(BASE, 1, white.surface);
    expect(householdTintWriting(c, white)).toBe(c);
  });

  it('turns the hue by the table and repeats after six', () => {
    const first = householdColour(BASE, 0, white.surface);
    HOUSEHOLD_HUE_STEPS.forEach((step, i) => {
      const c = householdColour(BASE, i, white.surface);
      // Rounding to bytes and darkening move the hue a little; the turn is right within 6 degrees.
      expect(Math.abs(turn(first, c) - step)).toBeLessThan(6);
    });
    for (let i = 0; i < 12; i += 1) {
      expect(householdColour(BASE, i + 6, white.surface)).toBe(householdColour(BASE, i, white.surface));
    }
  });

  it.each(Object.entries(LOOKS))('on %s, neighbouring households never share a colour', (_n, p) => {
    for (let i = 0; i < 24; i += 1) {
      expect(householdColour(BASE, i, p.surface)).not.toBe(householdColour(BASE, i + 1, p.surface));
    }
    const six = new Set([0, 1, 2, 3, 4, 5].map((i) => householdColour(BASE, i, p.surface)));
    expect(six.size).toBe(6);
  });

  it.each(Object.entries(LOOKS))('on %s, white writing on every household colour reaches 4.5 to 1', (_n, p) => {
    for (let i = 0; i < 12; i += 1) {
      expect(contrastRatio('#ffffff', householdColour(BASE, i, p.surface))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(Object.entries(LOOKS))('on %s, the look text on the tint, and white writing on the colour, both reach 4.5 to 1', (_n, p) => {
    for (let i = 0; i < 12; i += 1) {
      const c = householdColour(BASE, i, p.surface);
      const t = householdTint(c, p.surface);
      expect(contrastRatio(p.text, t)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('on White, the colour written on its tint reaches 4.5 to 1', () => {
    for (let i = 0; i < 12; i += 1) {
      const c = householdColour(BASE, i, white.surface);
      expect(contrastRatio(c, householdTint(c, white.surface))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('mixes the tint 89 percent toward the surface: white on White, the Dark surface on Dark', () => {
    const c = '#4361ee';
    expect(householdTint(c, '#ffffff')).toBe('#eaeefd');
    const onDark = householdTint(c, dark.surface);
    expect(onDark).not.toBe(householdTint(c, '#ffffff'));
    // Dark tint is dark: far nearer the Dark surface than white.
    expect(contrastRatio(onDark, dark.surface)).toBeLessThan(1.3);
    expect(contrastRatio(onDark, '#ffffff')).toBeGreaterThan(8);
  });

  it('is deterministic', () => {
    expect(householdColour(BASE, 3, white.surface)).toBe(householdColour(BASE, 3, white.surface));
    expect(householdTint('#4361ee', dark.surface)).toBe(householdTint('#4361ee', dark.surface));
  });
});

describe('second cross-app golden set (078 T008)', () => {
  it('matches the web for the brand blue base #2b7de9 on white', () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => householdColour('#2b7de9', i, '#ffffff'))).toEqual(
      ['#2469c4', '#5e2be9', '#16796c', '#b622ba', '#167927', '#c8255b'],
    );
  });
});
