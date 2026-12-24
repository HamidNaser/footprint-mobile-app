/**
 * 078: one colour per household on the Family screen (FR-008, FR-019).
 *
 * The same algorithm, names and step table as the web's `src/utils/householdColours.js`, so the
 * same base and surface give the same colours on both. On the phone the base is `palette.primary`
 * and the surface `palette.surface`, both read through `useLook()` by the caller:
 *
 *   const { palette } = useLook();
 *   const colour = householdColour(palette.primary, index, palette.surface);
 *   const tint = householdTint(colour, palette.surface);
 *   const writing = householdTintWriting(colour, palette); // what to write on the tint
 *
 * Household 0 is the base untouched. The others turn its hue by HOUSEHOLD_HUE_STEPS[index % 6]
 * in HSL (saturation and lightness kept). Then the colour is mixed toward black in 2 percent steps
 * until white writing on it reaches 4.5 to 1 and, only on a light surface, the colour written on
 * its own tint does too. Nothing passes: '#000000'.
 *
 * Dark look (FR-019): a colour deep enough for white writing is too close to a dark tint to be
 * read on it by any amount of darkening, so on Dark the writing on a tint is the look's own text
 * colour, never the household colour. `householdTintWriting` is the one place that decides.
 */
import { contrastRatio, relativeLuminance } from './journalLook';
import { white as whitePalette } from './palettes';

export const HOUSEHOLD_HUE_STEPS = Object.freeze([0, 42, -42, 84, -84, 126]);
export const TINT_AMOUNT = 0.89;
export const MIN_CONTRAST = 4.5;
const LIGHT_SURFACE = 0.18;
const WHITE = '#ffffff';
const DEFAULT_BASE = whitePalette.primary;

function parseHex(value) {
  if (typeof value !== 'string') return null;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function toHex(rgb) {
  return `#${rgb.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')).join('')}`;
}

function rgbToHsl([r, g, b]) {
  const [rn, gn, bn] = [r, g, b].map((n) => n / 255);
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function hslToRgb([h, s, l]) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const sector = Math.floor((((h % 360) + 360) % 360) / 60);
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][sector];
  return [r + m, g + m, b + m].map((n) => n * 255);
}

function mix(rgb, target, amount) {
  return rgb.map((n, i) => n + (target[i] - n) * amount);
}

/**
 * The tint of a colour: the colour mixed 89 percent toward the surface.
 * An unreadable colour falls back to the White look's primary; an unreadable surface to white.
 */
export function householdTint(colour, surface = WHITE) {
  const rgb = parseHex(colour) || parseHex(DEFAULT_BASE);
  const target = parseHex(surface) || [255, 255, 255];
  return toHex(mix(rgb, target, TINT_AMOUNT));
}

/**
 * @param {string} base the starting colour (`palette.primary`); unreadable means the White primary
 * @param {number} index position in the list shown; 6 and later repeat from 0
 * @param {string} [surface] what the tint sits on (`palette.surface`); white by default
 * @returns {string} lower-case #rrggbb
 */
export function householdColour(base, index, surface = WHITE) {
  const rgb = parseHex(base) || parseHex(DEFAULT_BASE);
  const n = HOUSEHOLD_HUE_STEPS.length;
  const position = Number.isFinite(index) ? ((Math.trunc(index) % n) + n) % n : 0;
  const step = HOUSEHOLD_HUE_STEPS[position];

  let turned = rgb;
  if (step !== 0) {
    const [h, s, l] = rgbToHsl(rgb);
    turned = hslToRgb([(h + step + 360) % 360, s, l]);
  }

  const lightSurface = relativeLuminance(surface) > LIGHT_SURFACE;
  for (let darker = 0; darker <= 50; darker += 1) {
    const hex = toHex(mix(turned, [0, 0, 0], darker * 0.02));
    if (contrastRatio(WHITE, hex) >= MIN_CONTRAST
      && (!lightSurface || contrastRatio(hex, householdTint(hex, surface)) >= MIN_CONTRAST)) return hex;
  }
  return '#000000';
}

/**
 * The colour to write on a household's tint (FR-019): the household colour itself on a light look,
 * the look's own text colour on Dark.
 * @param {string} colour the household colour
 * @param {{surface: string, text: string}} palette the look's palette
 */
export function householdTintWriting(colour, palette) {
  return relativeLuminance(palette.surface) > LIGHT_SURFACE ? colour : palette.text;
}
