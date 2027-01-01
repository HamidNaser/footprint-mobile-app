/**
 * 073 T008: the account's journal look -> the text style an entry is drawn in, on the phone
 * (FR-002, FR-007, FR-011; SC-003).
 *
 *   const style = getJournalTextStyle(look, theme, palette);
 *   <Text style={[styles.textContent, style]}>{entry.content}</Text>
 *
 * `look` is `LookService`'s `{ font, textSize, textColour }` (any of them `null` meaning "never
 * chosen"); `theme` is `useLook()`'s `look` -- 'white' or 'dark' -- and `palette` is its
 * `palette`. A pure function: it fetches nothing, stores nothing and reads no global state, so
 * it can be called in a render and tested without mounting anything.
 *
 * Three things are decided here.
 *
 * **Size** (research R4). Medium is today's size exactly -- a factor of 1 -- so a person who has
 * never touched the setting sees no change at all. Small is 0.875 and Large 1.25 of it, the same
 * three factors the web uses (`TEXT_SIZE_SCALE` in `foot-print-web`'s `JournalContext.jsx`), so
 * one account reads the same on both. On top of that each font carries its own factor, because
 * the same point size does not read the same in every typeface: Handwriting is 1.25 (research
 * R4) and the other five are 1. The two multiply, so Large Handwriting is 1.25 x 1.25.
 *
 * **Font** (FR-011's scale half). The six ids and their families are here; loading the three
 * bundled files is T011's job. A caller that knows a font has not loaded passes
 * `fontAvailable`, and the style falls back to Default -- family AND scale, so the words do not
 * come out 25% too big in a typeface that was never meant to be scaled.
 *
 * **Colour** (FR-007, research R6, SC-003). `null` means automatic and follows the theme, which
 * is the phone's own entry-text colour (`palette.textLabel`: #1c1c1e on White, #e8eef7 on Dark).
 * So does the Black swatch, `#333333` -- the web stores Black as `null` for exactly this reason
 * (`textColourForAccount` in its `JournalContext.jsx`), and treating the literal value the same
 * way means Black follows the theme however it reaches us. So does any value we cannot read:
 * a colour is never guessed at, and nothing here ever throws.
 *
 * Any other colour is drawn **exactly as saved on White**, and on **Dark** is mixed toward white
 * in its own hue until its contrast with the background reaches 4.5:1 -- WCAG AA for normal-size
 * text. Worked out every time it is drawn, from the colour and the background; there is no table
 * of pre-lightened colours to go stale, and nothing lightened is ever saved.
 *
 * ---
 *
 * **Why mixing toward white in sRGB, and why that is "the same hue".** The lightening is a
 * straight line in sRGB from the saved colour to white: `c' = c + t(255 - c)`, the plain English
 * meaning of "mixed toward white" and what CSS's own `color-mix(in srgb, c, white t%)` does.
 * It keeps the hue exactly, which is easy to see: `c' = (1 - t)c + 255t`, so every difference
 * between two channels -- `R' - G' = (1 - t)(R - G)`, and likewise for the others -- and the
 * max-minus-min those differences are measured against all shrink by the same factor `(1 - t)`.
 * HSL hue is a ratio of those differences, so it comes out unchanged; only saturation drops and
 * lightness rises, which is what "lightened within its colour family" means. Rounding to 8 bits
 * a channel is the only thing that moves the hue at all, and then by a fraction of a degree.
 *
 * Raising HSL lightness with hue and saturation held was the alternative. It preserves hue too,
 * but it is not the same path -- it keeps HSL saturation, which for a dark colour means driving
 * the channels apart as well as up -- and it needs two conversions each way for no gain. The
 * sRGB line also has the property the search below leans on: every channel is non-decreasing in
 * `t`, so relative luminance, and therefore contrast against a darker background, is monotonic.
 *
 * **Why a search and not a formula.** A single jump (say "always 40% toward white") either
 * misses 4.5:1 for a very dark colour or washes a mid colour out. There is no closed form for
 * `t` either: relative luminance is a sum of three different channels each put through the sRGB
 * transfer curve. So `lightenForContrast` bisects `t` on the predicate "the ROUNDED colour at
 * `t` clears the target". Rounding each channel is a non-decreasing step function of `t`, and
 * luminance rises with every channel, so the predicate is monotonic and bisection finds the
 * first point on the line that clears it -- the least lightening that works, with the rounding
 * inside the search rather than applied after it, where it could drop the answer back under the
 * threshold.
 */

import { Platform } from 'react-native';
import { palettes } from './palettes';

/** WCAG AA for normal-size text. */
export const CONTRAST_TARGET = 4.5;

/** Today's entry text on the phone: `textContent` in `components/journal/JournalEntryCard.js`. */
export const BASE_FONT_SIZE = 15;
export const BASE_LINE_HEIGHT = 22;

/**
 * How each size scales the entry text, relative to Medium (research R4, FR-002). The same three
 * factors as the web's `TEXT_SIZE_SCALE`; Medium is today's size, so the setting changes nothing
 * for anybody who has never used it.
 */
export const TEXT_SIZE_SCALE = Object.freeze({ small: 0.875, medium: 1, large: 1.25 });

/** The size a never-chosen (`null`) or unreadable value reads as: today's. */
export const DEFAULT_TEXT_SIZE = 'medium';

/** The font a never-chosen (`null`), unreadable or unloaded value reads as. */
export const DEFAULT_FONT = 'default';

/**
 * Each font's own factor (research R4), so Medium reads the same whichever font is chosen.
 * Handwriting faces are drawn small for their point size; the other four are system or
 * book faces at their normal size.
 */
export const FONT_SCALE = Object.freeze({
  default: 1,
  serif: 1,
  monospace: 1,
  handwriting: 1.25,
  elegant: 1,
  bookserif: 1,
});

/**
 * The family each font draws in. `default` is `undefined` on purpose: no `fontFamily` leaves
 * React Native to use the platform's own interface face, which is exactly today's rendering.
 * `handwriting` and `elegant` name the two files T011 bundles and loads with `expo-font`; until
 * they have loaded a caller should say so through `fontAvailable` rather than draw a family the
 * platform does not have.
 */
export const JOURNAL_FONT_FAMILIES = Object.freeze({
  default: undefined,
  serif: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' }),
  monospace: Platform.select({ ios: 'Courier New', android: 'monospace', default: 'Courier New' }),
  handwriting: 'Caveat',
  elegant: 'PlayfairDisplay',
  bookserif: 'SourceSerif4',
});

/**
 * The saved colours that mean "automatic", not a colour: `#333333` is the web's Black swatch
 * (FR-007). Compared after `parseColour`, so `#333`, `#333333` and `#333333` in capitals are
 * all the same answer.
 */
const AUTOMATIC = Object.freeze({ r: 0x33, g: 0x33, b: 0x33 });

/**
 * The six colours the phone offers (073 T013, FR-007, US3 scenario 2) -- exactly
 * `foot-print-web`'s own `colorPresets` (`JournalCustomizationSidebar.jsx`,
 * `origin/release/1.0`), ids, values and order, so one account's colour means the same thing on
 * both. The web also offers a free colour picker beside these; the phone offers only the six,
 * and a colour chosen on the web that is none of them is kept and shown with none ticked
 * (FR-014) rather than snapped to the nearest.
 *
 * Black is first and is the "automatic" one: `#333333` is stored as `null` (see `AUTOMATIC`
 * above and the web's `textColourForAccount`), which is why it follows the phone's own
 * White/Dark theme instead of being drawn literally.
 *
 * They live in `src/theme/` rather than beside the screen because a colour literal anywhere
 * else under `src/` is a guard failure (`theme/__tests__/noStrayColours.test.js`) -- and because
 * this is where the rules about what a saved colour means already are.
 */
export const TEXT_COLOUR_SWATCHES = Object.freeze([
  Object.freeze({ id: 'black', colour: '#333333', name: 'Black' }),
  Object.freeze({ id: 'navy', colour: '#1a365d', name: 'Navy' }),
  Object.freeze({ id: 'brown', colour: '#5d4037', name: 'Brown' }),
  Object.freeze({ id: 'maroon', colour: '#800020', name: 'Maroon' }),
  Object.freeze({ id: 'forest', colour: '#2d5a27', name: 'Forest' }),
  Object.freeze({ id: 'purple', colour: '#4a148c', name: 'Purple' }),
]);

const HEX = /^#?(?:([0-9a-f]{3})|([0-9a-f]{6}))$/;

/**
 * A saved colour as channels, or `null` for anything this does not recognise -- including
 * `null` itself, a named colour, an `rgb(...)` string and an `#rrggbbaa` value. Never throws
 * and never guesses: an unrecognised value is handled as "follow the theme" upstream.
 * @param {unknown} value
 * @returns {{r: number, g: number, b: number}|null}
 */
export function parseColour(value) {
  if (typeof value !== 'string') return null;
  const match = HEX.exec(value.trim().toLowerCase());
  if (!match) return null;
  const six = match[2] ?? match[1].replace(/(.)/g, '$1$1');
  return {
    r: parseInt(six.slice(0, 2), 16),
    g: parseInt(six.slice(2, 4), 16),
    b: parseInt(six.slice(4, 6), 16),
  };
}

/**
 * Whether two saved colours are the same colour, however they are spelled (`#333`, `#333333`,
 * `#333333` in capitals, a stray space). Anything unreadable equals nothing, not even itself:
 * a value this module cannot read is not a colour, so it can never tick a swatch.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
export function sameColour(a, b) {
  const left = parseColour(a);
  const right = parseColour(b);
  if (!left || !right) return false;
  return left.r === right.r && left.g === right.g && left.b === right.b;
}

/**
 * Whether a saved colour means "automatic" -- follow the phone's own White/Dark theme. That is
 * `null` (never chosen), the Black swatch `#333333`, and anything unreadable, which is exactly
 * what `getJournalTextStyle` draws with the theme's own colour.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isAutomaticTextColour(value) {
  const rgb = parseColour(value);
  return !rgb || (rgb.r === AUTOMATIC.r && rgb.g === AUTOMATIC.g && rgb.b === AUTOMATIC.b);
}

/**
 * What to SAVE for a colour shown on screen: "automatic" is stored as `null`, exactly as the
 * web stores its own Black (`textColourForAccount` in `foot-print-web`'s `JournalContext.jsx`),
 * so the two clients agree about what Black means. Any other colour is stored as the same
 * colour written canonically, `#rrggbb` in lower case -- including a custom colour from the web
 * the phone's six swatches do not offer, which is how saving a font change here cannot lose it
 * (FR-014).
 *
 * ⚠ **Why it is rewritten rather than passed through, 073 T013 fix round 1 (I3).** This module
 * reads more spellings than the save route accepts: `parseColour` takes `#rgb` and a value with
 * no `#` at all, while the Hub requires exactly `^#[0-9A-Fa-f]{6}$`
 * (`SettingsController.UpdateLookSettings`, 400 `invalid_value` otherwise). An account holding
 * `#a3f` or `7b2d8e` -- which this screen shows perfectly well -- would therefore have had
 * **every** save from the Journal look screen refused, font-only ones included, until the
 * person picked a swatch and destroyed the colour: FR-014's loss reached from the other side.
 * Passing the value through was only ever safe by luck, because the web's `<input type="color">`
 * happens to emit lower-case `#rrggbb`. Canonicalising makes the client provably conformant,
 * and `toHex(parseColour(v))` is the same colour: `#a3f` -> `#aa33ff`, `7b2d8e` -> `#7b2d8e`.
 *
 * @param {unknown} value
 * @returns {string|null} `null` for automatic, otherwise `#rrggbb`
 */
export function textColourForAccount(value) {
  const rgb = parseColour(value);
  if (!rgb || (rgb.r === AUTOMATIC.r && rgb.g === AUTOMATIC.g && rgb.b === AUTOMATIC.b)) return null;
  return toHex(rgb);
}

/**
 * A hex string or a channels object, as channels -- or `null` for anything that is neither.
 * The object form is checked rather than trusted: `{}` or `{r: 'a'}` would otherwise sail
 * through into the arithmetic and come out as `NaN`, which compares false against everything
 * and would quietly turn a contrast test into "it does not clear, ever".
 * @param {unknown} colour
 * @returns {{r: number, g: number, b: number}|null}
 */
function channelsOf(colour) {
  if (typeof colour === 'string') return parseColour(colour);
  if (colour
    && Number.isFinite(colour.r) && Number.isFinite(colour.g) && Number.isFinite(colour.b)) {
    return colour;
  }
  return null;
}

/** Channels (0-255, not necessarily whole) back to `#rrggbb`. */
function toHex({ r, g, b }) {
  const byte = (c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0');
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

/** One sRGB channel (0-255) to its linear value, per WCAG 2.x. */
function linearise(channel) {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * WCAG 2.x relative luminance, 0 for black and 1 for white.
 *
 * ⚠ An unreadable value comes back as 0, which is black. That is the cautious answer for a
 * **foreground** -- the darkest thing that could be drawn, so a contrast test on it understates
 * rather than overstates -- and the **anti-cautious** one for a **background**, black being the
 * most generous background there is. Anything measuring a background must therefore check
 * `parseColour` itself rather than lean on this; `lightenForContrast` does, and fails closed.
 *
 * @param {string|{r: number, g: number, b: number}} colour a hex string or channels
 * @returns {number} 0 for an unreadable value -- see the warning above
 */
export function relativeLuminance(colour) {
  const rgb = channelsOf(colour);
  if (!rgb) return 0;
  return 0.2126 * linearise(rgb.r) + 0.7152 * linearise(rgb.g) + 0.0722 * linearise(rgb.b);
}

/**
 * WCAG 2.x contrast ratio, `(lighter + 0.05) / (darker + 0.05)`: 1 for two equal colours and 21
 * for black against white. Symmetric -- which colour is given first makes no difference.
 * @param {string|{r: number, g: number, b: number}} a
 * @param {string|{r: number, g: number, b: number}} b
 * @returns {number}
 */
export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The point `t` of the way from `rgb` to white, channels rounded to whole bytes. */
function mixTowardWhite(rgb, t) {
  return {
    r: Math.round(rgb.r + t * (255 - rgb.r)),
    g: Math.round(rgb.g + t * (255 - rgb.g)),
    b: Math.round(rgb.b + t * (255 - rgb.b)),
  };
}

/**
 * How many halvings of [0, 1] the search takes.
 *
 * Enough to land inside the narrowest possible window, provably. A channel's rounding boundaries
 * sit at `t = (2k + 1 - 2c) / (2(255 - c))`, rationals whose denominator is at most 510, so two
 * distinct boundaries -- and therefore two consecutive distinct colours on the line -- can never
 * be closer together than `1 / 510^2`, about 4 parts in ten million. 2^-40 is six orders of
 * magnitude finer than that. (The narrowest window the six swatches and the test's custom
 * colours actually produce is Brown's, about 5 parts in a hundred thousand.)
 */
const BISECTIONS = 40;

/**
 * The saved colour mixed toward white, in its own hue, by the least amount that brings its
 * contrast with `background` up to `target` (research R6, FR-007, SC-003). A colour that
 * already clears the target comes back untouched.
 *
 * If even white cannot clear the target -- which no colour in the Dark palette comes close to,
 * white being 15.2:1 on the Dark card -- white is returned as the best that can be done, rather
 * than throwing or looping. So is an unreadable `colour`, which is the brightest, and so safest,
 * thing to draw on a dark background; `getJournalTextStyle` never reaches that path, because it
 * sends an unreadable colour to the theme instead.
 *
 * **An unreadable `background` also returns white, and that is the whole point.** This function
 * knows one direction -- lighter -- so the only way it can fail closed is to go all the way. The
 * tempting alternative, letting `relativeLuminance` return 0 for a background it cannot read, is
 * exactly backwards: black is the most generous background there is, so an unreadable background
 * would silently come out UNDER-lightened and the 4.5:1 promise would be quietly broken with
 * nothing to show for it. Measured before this was fixed, navy `#1a365d` against
 * `'rgba(42,65,99,1)'` -- a spelling this module does not take, though `theme/testing/lookKit.js`
 * does -- came back as `#627690`: lightened, and clearing 4.5:1 against the BLACK it had
 * silently substituted, but only 2.218:1 against the panel actually behind it. That is the worst
 * shape a bug can have, since the answer looks like a considered one.
 *
 * A caller whose background might be LIGHT should not use this directly; it would get white on
 * white. Use `getJournalTextStyle`, which has a theme colour to fall back on and uses it.
 *
 * @param {string|{r: number, g: number, b: number}} colour the saved colour
 * @param {string|{r: number, g: number, b: number}} background what it is drawn on
 * @param {number} [target] the contrast ratio to reach
 * @returns {string} `#rrggbb`
 */
export function lightenForContrast(colour, background, target = CONTRAST_TARGET) {
  const rgb = channelsOf(colour);
  if (!rgb) return '#ffffff';

  const backgroundRgb = channelsOf(background);
  // Fails closed: an unknown background forces the most lightening there is, never the least.
  if (!backgroundRgb) return '#ffffff';

  const backgroundLuminance = relativeLuminance(backgroundRgb);
  const clears = (candidate) => {
    const l = relativeLuminance(candidate);
    return (Math.max(l, backgroundLuminance) + 0.05)
      / (Math.min(l, backgroundLuminance) + 0.05) >= target;
  };

  if (clears(rgb)) return toHex(rgb);
  // White is the most this can do. If it is not enough, nothing on the line is.
  if (!clears({ r: 255, g: 255, b: 255 })) return '#ffffff';

  // `clears(mixTowardWhite(rgb, t))` goes false-then-true in `t`, never back, so bisection
  // converges on the first point of the line that clears the target. `low` never clears, `high`
  // always does.
  //
  // Why it never goes back: every channel is non-decreasing in `t`, rounding included, so
  // luminance is too. Contrast itself is NOT monotonic in luminance -- it is V-shaped, falling to
  // 1:1 as a colour passes the background's own luminance and rising after -- but the two
  // early returns above take care of that. A colour darker than the background either already
  // clears the target (returned untouched) or is on the falling side with a ratio under it, and
  // on the falling side the predicate is false throughout. So the only crossing left is the one
  // on the rising side, above the background, which is the one being looked for.
  let low = 0;
  let high = 1;
  for (let i = 0; i < BISECTIONS; i += 1) {
    const mid = (low + high) / 2;
    if (clears(mixTowardWhite(rgb, mid))) high = mid;
    else low = mid;
  }
  return toHex(mixTowardWhite(rgb, high));
}

/** 'dark' or 'white'; anything else is White, matching `LookProvider`'s `normaliseLook`. */
function themeName(theme) {
  return theme === 'dark' ? 'dark' : 'white';
}

/** A size the phone offers, or today's. */
function resolveTextSize(textSize) {
  return Object.prototype.hasOwnProperty.call(TEXT_SIZE_SCALE, textSize)
    ? textSize
    : DEFAULT_TEXT_SIZE;
}

/** A font the phone offers AND can draw, or Default -- family and scale together (FR-011). */
function resolveFont(font, fontAvailable) {
  if (!Object.prototype.hasOwnProperty.call(FONT_SCALE, font)) return DEFAULT_FONT;
  if (typeof fontAvailable === 'function' && !fontAvailable(font)) return DEFAULT_FONT;
  return font;
}

/**
 * The style an entry's text is drawn in for a given look and theme.
 *
 * @param {{font?: string|null, textSize?: string|null, textColour?: string|null}} look
 *   the account's journal look (`LookService`). Anything missing or unreadable reads as today's.
 * @param {'white'|'dark'} theme which look the phone is showing (`useLook()`'s `look`)
 * @param {object} [palette] that look's palette (`useLook()`'s `palette`); defaults to the
 *   matching one from `palettes`
 * @param {object} [options]
 * @param {string} [options.backgroundColour] what the text is drawn on, which is what the Dark
 *   contrast is measured against. Defaults to `palette.surface`, the entry card's own background
 *   (`JournalEntryCard`'s `card`). A caller drawing entry text on something else should say so --
 *   as `#rgb` or `#rrggbb`: an `rgba(...)` or named spelling is not read, and rather than measure
 *   against a guess the colour falls back to `themeColour` (and warns in development).
 * @param {string} [options.themeColour] the colour "automatic" means. Defaults to
 *   `palette.textLabel`, which is what the entry's text is drawn in today.
 * @param {number} [options.baseFontSize] the size Medium means. Defaults to today's 15.
 * @param {number} [options.baseLineHeight] the line height at that size. Defaults to today's 22.
 * @param {(fontId: string) => boolean} [options.fontAvailable] whether a font can be drawn yet
 *   (T011's `expo-font` loading state). Anything it says no to draws the Default font.
 * @returns {{fontFamily: string|undefined, fontSize: number, lineHeight: number, color: string}}
 */
export function getJournalTextStyle(look, theme, palette, options = {}) {
  const name = themeName(theme);
  const colours = palette || palettes[name];
  const {
    backgroundColour = colours.surface,
    themeColour = colours.textLabel,
    baseFontSize = BASE_FONT_SIZE,
    baseLineHeight = BASE_LINE_HEIGHT,
    fontAvailable,
  } = options;

  const font = resolveFont(look?.font, fontAvailable);
  const textSize = resolveTextSize(look?.textSize);
  const factor = TEXT_SIZE_SCALE[textSize] * FONT_SCALE[font];

  return {
    fontFamily: JOURNAL_FONT_FAMILIES[font],
    fontSize: baseFontSize * factor,
    lineHeight: baseLineHeight * factor,
    color: resolveColour(look?.textColour, name, themeColour, backgroundColour),
  };
}

/**
 * The colour to draw in. `null`, Black and anything unreadable follow the theme; any other
 * colour is exactly as saved on White and lightened to 4.5:1 on Dark (FR-007, SC-003).
 *
 * A background this module cannot read is treated the same way as a colour it cannot read: the
 * theme's own colour, which is the one pairing already known to read on the theme's own surfaces.
 * It is a caller's mistake rather than a person's choice, so it also says so in development --
 * "fails closed" means refusing to guess AND being audible about it, not just refusing quietly.
 */
function resolveColour(textColour, name, themeColour, backgroundColour) {
  const rgb = parseColour(textColour);
  if (!rgb) return themeColour;
  if (rgb.r === AUTOMATIC.r && rgb.g === AUTOMATIC.g && rgb.b === AUTOMATIC.b) return themeColour;
  // White: exactly what was saved, spelling and all -- it is shown as the person chose it.
  if (name !== 'dark') return textColour.trim();
  if (!channelsOf(backgroundColour)) {
    if (__DEV__) {
      console.warn(
        '[journalLook] backgroundColour is not a colour this reads (#rgb or #rrggbb): '
        + `${String(backgroundColour)}. Drawing the theme's own text colour instead, because the `
        + '4.5:1 guarantee cannot be checked against a background that cannot be measured.',
      );
    }
    return themeColour;
  }
  return lightenForContrast(rgb, backgroundColour);
}

export default getJournalTextStyle;
