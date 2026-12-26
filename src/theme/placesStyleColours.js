/**
 * 082: the colours of the two new Places styles, "Tree" and "Cards", on the White and Dark looks.
 *
 * The website mixes the cover's colour into each surface; the phone has no cover colours (design
 * record section 7), so every surface here is the palette's PRIMARY mixed into the palette's
 * SURFACE (on Dark that is the dark surface, so depth reads correctly). Each "a N%" of the
 * drawings' tables (section 5.1 Tree, 5.2 Cards) is multiplied by that style's shading number
 * and capped at 100%:  amount = min(1, N / 100 * shade / 100).
 *
 * THE SHADING NUMBERS, the one place to change how strong a style's tint is. 100 is the drawings'
 * strength; 150 is half as strong again. The phone's number may differ from the web's.
 */
import { contrastRatio, parseColour } from './journalLook';
import { white, dark } from './palettes';

export const TREE_SHADE = 100;
export const CARDS_SHADE = 100;

const PALETTES = { white, dark };
const MIN_CONTRAST = 4.5;

export const TREE_SURFACES = Object.freeze([
  'panel', 'groupRow', 'addressRow', 'cardFrom', 'cardTo', 'cardBorder', 'cardShadow',
  'yearsBox', 'yearsEdge', 'calendarCircle', 'text', 'textSecondary', 'line', 'dotTree', 'dotYears',
]);
export const CARDS_SURFACES = Object.freeze([
  'panel', 'rowTop', 'rowBottom', 'cardTop', 'cardBottom', 'yearsBox', 'chevronCircle', 'yearChip',
  'edge', 'strongEdge', 'viewAllFrom', 'viewAllTo', 'memoriesChipFrom', 'memoriesChipTo',
  'text', 'textSecondary', 'onViewAll', 'onMemoriesChip',
]);

const hex = (rgb) =>
  `#${[rgb.r, rgb.g, rgb.b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

/** `tint` mixed into `base` by `amount` (0..1), as a hex colour. */
function mix(base, tint, amount) {
  const a = parseColour(base);
  const b = parseColour(tint);
  const t = Math.min(1, Math.max(0, amount));
  return hex({ r: a.r + t * (b.r - a.r), g: a.g + t * (b.g - a.g), b: a.b + t * (b.b - a.b) });
}

/** The first candidate that reaches 4.5:1 on every surface; else the one that comes nearest. */
function readable(candidates, surfaces) {
  const worst = (c) => Math.min(...surfaces.map((s) => contrastRatio(c, s)));
  let best = candidates[0];
  for (const c of candidates) {
    if (worst(c) >= MIN_CONTRAST) return c;
    if (worst(c) > worst(best)) best = c;
  }
  return best;
}

/** `colour` stepped toward `toward` until it reads on every surface (a quiet text kept quiet). */
function stepped(colour, toward, surfaces) {
  const list = [];
  for (let i = 0; i <= 20; i += 1) list.push(mix(colour, toward, i / 20));
  return readable(list, surfaces);
}

/**
 * @param {object|'white'|'dark'} paletteOrTheme a palette from palettes.js, or its name
 * @param {'tree'|'cards'} style
 * @param {{shade?: number}} [options] `shade` replaces the style's constant (tests)
 * @returns {Record<string,string>} named colours: TREE_SURFACES or CARDS_SURFACES
 */
export function placesStyleColours(paletteOrTheme, style, { shade } = {}) {
  const palette = typeof paletteOrTheme === 'string' ? PALETTES[paletteOrTheme] : paletteOrTheme;
  if (!palette) throw new Error(`placesStyleColours: unknown theme ${String(paletteOrTheme)}`);
  if (style !== 'tree' && style !== 'cards') throw new Error(`placesStyleColours: unknown style ${String(style)}`);
  const strength = shade ?? (style === 'tree' ? TREE_SHADE : CARDS_SHADE);
  const base = palette.surface;
  const tint = palette.primary;
  // "a N%" multiplied by the shading number; "fixed" percentages are not multiplied.
  const a = (pct) => mix(base, tint, (pct / 100) * (strength / 100));
  const fixed = (pct) => mix(base, tint, pct / 100);

  if (style === 'tree') {
    const s = {
      panel: a(8),
      groupRow: a(13),
      addressRow: a(8),
      cardFrom: a(18),
      cardTo: a(25),
      cardBorder: a(48),
      yearsBox: a(6),
      yearsEdge: a(16),
      calendarCircle: a(30),
    };
    const fills = [s.panel, s.groupRow, s.addressRow, s.cardFrom, s.cardTo, s.yearsBox, s.calendarCircle];
    const text = readable([palette.text, palette.textStrong], fills);
    const { r, g, b } = parseColour(tint);
    return {
      ...s,
      cardShadow: `rgba(${r},${g},${b},${Math.min(1, 0.18 * (strength / 100)).toFixed(3)})`,
      text,
      textSecondary: stepped(palette.textSecondary, text, fills),
      line: fixed(40),
      dotTree: fixed(80),
      dotYears: fixed(70),
    };
  }

  const s = {
    panel: a(22),
    rowTop: a(14),
    rowBottom: a(30),
    cardTop: a(10),
    cardBottom: a(20),
    yearsBox: a(13),
    chevronCircle: a(45),
    yearChip: a(45),
    edge: a(36),
    strongEdge: a(55),
    viewAllFrom: a(50),
    viewAllTo: a(66),
    memoriesChipTo: a(22),
  };
  const fills = [
    s.panel, s.rowTop, s.rowBottom, s.cardTop, s.cardBottom, s.yearsBox, s.chevronCircle, s.yearChip,
  ];
  const text = readable([palette.text, palette.textStrong], fills);
  // The button's writing must read on its gradient. At a very high shade the gradient reaches the
  // primary itself, where neither white nor black writing reaches 4.5:1, so the gradient is
  // deepened toward black, a step at a time, until the writing passes.
  let buttonFills = [s.viewAllFrom, s.viewAllTo];
  const buttonInk = (fills) => readable([palette.onPrimary, palette.text, palette.textStrong, '#000000'], fills);
  for (let i = 1; i <= 50 && Math.min(...buttonFills.map((f) => contrastRatio(buttonInk(buttonFills), f))) < MIN_CONTRAST; i += 1) {
    buttonFills = [s.viewAllFrom, s.viewAllTo].map((f) => mix(f, '#000000', i * 0.02));
  }
  [s.viewAllFrom, s.viewAllTo] = buttonFills;
  const chipFills = [s.memoriesChipTo, s.cardBottom];
  return {
    ...s,
    memoriesChipFrom: 'transparent',
    text,
    textSecondary: stepped(palette.textSecondary, text, fills),
    onViewAll: buttonInk(buttonFills),
    onMemoriesChip: readable([palette.primaryText, palette.text, palette.textStrong], chipFills),
  };
}
