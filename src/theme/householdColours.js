/**
 * 078: one colour per household on the Family screen (FR-008, FR-019).
 *
 * The same function, names and step table as the web's `src/utils/householdColours.js`, so the
 * same base gives the same colours on both. On the phone the base is `palette.primary` and the
 * surface is `palette.surface`, both read through `useLook()` by the caller:
 *
 *   const p = useLook().palette;
 *   const colour = householdColour(p.primary, index, p.surface);
 *   const tint = householdTint(colour, p.surface);
 *
 * A colour is the base with its hue turned by HOUSEHOLD_HUE_STEPS[index % 6], saturation and
 * lightness kept, then darkened in 2 percent steps until white writing on it reaches 4.5 to 1.
 * On a light surface it is darkened further until the colour written on its own tint also reaches
 * 4.5 to 1. On a dark surface that is impossible by darkening (a colour deep enough for white
 * writing is too close to a dark tint), so there the writing on the tint is the look's own text
 * colour, which the tint, being 89 percent surface, leaves readable.
 */
import { contrastRatio, parseColour, relativeLuminance } from './journalLook';

export const HOUSEHOLD_HUE_STEPS = Object.freeze([0, 42, -42, 84, -84, 126]);
const TARGET = 4.5;
const TINT_SHARE = 0.89;
const STEP = 2;
const LIGHT_SURFACE = 0.18;

function toHsl({ r, g, b }) {
  const [R, G, B] = [r, g, b].map((v) => v / 255);
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s: s * 100, l: l * 100 };
}

function toHex({ h, s, l }) {
  const S = s / 100;
  const L = l / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const f = (n) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)]
    .map((v) => Math.round(v * 255).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** The colour `share` of the way from `colour` toward `surface`, channels rounded to bytes. */
function mix(colour, surface, share) {
  const c = parseColour(colour);
  const s = parseColour(surface);
  if (!c || !s) return colour;
  const ch = (a, b) => Math.round(a + share * (b - a)).toString(16).padStart(2, '0');
  return `#${ch(c.r, s.r)}${ch(c.g, s.g)}${ch(c.b, s.b)}`;
}

/** The household's softened background: its colour mixed 89 percent toward the surface. */
export function householdTint(colour, surface) {
  return mix(colour, surface, TINT_SHARE);
}

/**
 * @param {string} base the starting colour (`palette.primary`)
 * @param {number} index the household's position in the list shown
 * @param {string} [surface] the colour the tint will sit on (`palette.surface`); default white
 * @returns {string} lower-case #rrggbb
 */
export function householdColour(base, index, surface = '#ffffff') {
  const rgb = parseColour(base);
  if (!rgb) return base;
  const steps = HOUSEHOLD_HUE_STEPS;
  const turn = steps[((index % steps.length) + steps.length) % steps.length];
  const hsl = toHsl(rgb);
  hsl.h = (((hsl.h + turn) % 360) + 360) % 360;
  const lightSurface = relativeLuminance(surface) > LIGHT_SURFACE;
  const ok = (hex) =>
    contrastRatio('#ffffff', hex) >= TARGET &&
    (!lightSurface || contrastRatio(hex, householdTint(hex, surface)) >= TARGET);
  let hex = toHex(hsl);
  while (!ok(hex) && hsl.l > 0) {
    hsl.l = Math.max(0, hsl.l - STEP);
    hex = toHex(hsl);
  }
  return hex;
}
