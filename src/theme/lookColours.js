/**
 * 084 T005: the website's colour working-out, ported exactly -- `foot-print-web`
 * `src/utils/lookColours.js` as on `origin/release/1.0` (feature 056 there). From one theme
 * colour (or none) it works out the button colour, its hover, a light tint, the writing that goes
 * ON the button and the colour to use as writing on white. The phone needs `.button`: the cover
 * colour that tints the New screen frame is `lookColours(accent).button`, and it must come out
 * the same as the website's for the same cover (SC-002).
 *
 * It has its own contrast maths on purpose, character for character the website's, so this file
 * never drifts with `journalLook.js`. Pure; no React. Expected values in the tests were produced
 * by running the website's function.
 */

/** Today's blue, used when a theme has no colour of its own. */
export const DEFAULT_LOOK_COLOUR = '#2B7DE9';

export const MIN_CONTRAST = 4.5;

const WHITE = '#ffffff';
const DARK_WRITING = '#1a1a1a';

function parseHex(value) {
  if (typeof value !== 'string') return null;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function toHex(rgb) {
  return '#' + rgb.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')).join('');
}

function luminance(rgb) {
  const [r, g, b] = rgb.map((n) => {
    const s = n / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const la = luminance(parseHex(a));
  const lb = luminance(parseHex(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function mix(rgb, target, amount) {
  return rgb.map((n, i) => n + (target[i] - n) * amount);
}

/** Darken in small steps until the colour reaches `MIN_CONTRAST` against white and against `tint`. */
function darkenForWhite(rgb, tint) {
  let current = rgb;
  for (let step = 0; step <= 100; step++) {
    const hex = toHex(current);
    if (contrast(hex, WHITE) >= MIN_CONTRAST && contrast(hex, tint) >= MIN_CONTRAST) return hex;
    current = mix(rgb, [0, 0, 0], (step + 1) / 100);
  }
  return '#000000';
}

/**
 * @param {string|null|undefined} colour a hex colour such as '#d9cbb0'; anything else means "none"
 * @returns {{base:string, button:string, hover:string, light:string, onButton:string, onWhite:string}}
 */
export function lookColours(colour) {
  const rgb = parseHex(colour) || parseHex(DEFAULT_LOOK_COLOUR);
  const base = toHex(rgb);

  // A mid-tone can fail with both white and dark writing. Then the button takes the nearest
  // darker shade that white writing can be read on; `base` stays the exact colour.
  let buttonRgb = rgb;
  for (let step = 1; step <= 100; step++) {
    const hex = toHex(buttonRgb);
    if (contrast(WHITE, hex) >= MIN_CONTRAST || contrast(DARK_WRITING, hex) >= MIN_CONTRAST) break;
    buttonRgb = mix(rgb, [0, 0, 0], step / 100);
  }
  const button = toHex(buttonRgb);

  const onButton = contrast(WHITE, button) >= contrast(DARK_WRITING, button) ? WHITE : DARK_WRITING;

  // Hover is a little darker, but never so dark that dark writing on it stops being readable.
  let hover = button;
  for (let amount = 0.12; amount > 0; amount -= 0.02) {
    const candidate = toHex(mix(buttonRgb, [0, 0, 0], amount));
    if (contrast(onButton, candidate) >= MIN_CONTRAST) { hover = candidate; break; }
  }

  const light = toHex(mix(rgb, [255, 255, 255], 0.88));

  return {
    base,
    button,
    hover,
    light,
    onButton,
    onWhite: darkenForWhite(rgb, light),
  };
}
