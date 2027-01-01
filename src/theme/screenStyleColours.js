/**
 * 103 T002: every colour of the New screen frame, for one look. Two fixed tables (spec FR-002,
 * data-model.md "Fixed roles"): Light and Dark. The cover colour no longer reaches them.
 *
 *   screenStyleColours(look) -> { page, script, shadow, transparent, panel, te, picker, kinds,
 *                                 calendar, tabBar, header }
 *
 * - `look` is the app's 'white' | 'dark' (anything else reads Light). A second argument, still
 *   passed by older callers, is ignored.
 * - `tint(n)` = n of the accent mixed into the card, in sRGB, rounded once at the end.
 * - Shadows are React Native shadow style objects to spread into a style.
 *
 * Pure; no React. The only place the frame's colour values and 'transparent' live.
 */
import { contrastRatio } from './journalLook';

const WHITE = '#ffffff';

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

/** `n` (0..1) of `colour` mixed into `base`; both hex or [r, g, b]. Unrounded. */
function mixRaw(base, colour, n) {
  const b = typeof base === 'string' ? toRgb(base) : base;
  const c = typeof colour === 'string' ? toRgb(colour) : colour;
  return b.map((v, i) => v + (c[i] - v) * n);
}
const mix = (base, colour, n) => toHex(mixRaw(base, colour, n));

/**
 * 102 T002: `colour` moved toward black (`dir` -1) or white (`dir` 1), by the least amount (1%
 * steps, rounded once) that reaches `target` contrast on every colour in `backgrounds`. Comes back
 * untouched when it already does; the end of the line (black / white) when nothing does.
 */
function adapt(colour, backgrounds, target, dir) {
  const end = dir > 0 ? WHITE : '#000000';
  for (let n = 0; n <= 100; n += 1) {
    const hex = n === 0 ? colour : mix(colour, end, n / 100);
    if (backgrounds.every((bg) => contrastRatio(hex, bg) >= target)) return hex;
  }
  return end;
}

// Content-type marks: today's muted colours, adapted once against the fixed card below.
const KIND_WHITE = { photo: '#397d58', text: '#486e9e', audio: '#85649c', video: '#ac792c' };

// Today's palette.textAmber for each look: the meaning (amber) of a "Not shared" line.
const AMBER_TEXT = { white: '#c7682a', dark: '#e08a4c' };

const shadow = (colour, opacity) => ({
  shadowColor: colour,
  shadowOpacity: opacity,
  shadowOffset: { width: 0, height: 1 },
  shadowRadius: 3,
});

const CALENDAR = { body: WHITE, edge: '#d9d9de', top: '#ff4d5e', rings: '#5b3b8c', star: '#ffb300' };
const BELL = { body: '#ffb300', clapper: '#e8890c' };

const FIXED = {
  white: {
    page: '#f8f5ef', card: '#ffffff', accent: '#875333', text: '#302b25', secondary: '#686762',
    border: '#e5ded5', connector: '#cfc4b6', onAccent: '#ffffff',
    // 104 T002: state row, initials tile, divider between closed memories.
    region: '#efe8de', tile: '#e6dacb', divider: '#ece5db',
  },
  dark: {
    page: '#111820', card: '#1d2631', accent: '#d3a477', text: '#f4efe7', secondary: '#b4bdc8',
    border: '#35404e', connector: '#4a5666', onAccent: '#111820',
    region: '#252f3b', tile: '#303b49', divider: '#2a3441',
  },
};

/** Kind marks against the fixed card: Light darkens, Dark lightens, until at least 3:1. */
function kindsFor(dark, card) {
  const kinds = {};
  Object.keys(KIND_WHITE).forEach((k) => {
    kinds[k] = adapt(dark ? mix(KIND_WHITE[k], WHITE, 0.3) : KIND_WHITE[k], [card], 3, dark ? 1 : -1);
  });
  return kinds;
}

export function screenStyleColours(look) {
  const dark = look === 'dark';
  const f = FIXED[dark ? 'dark' : 'white'];
  const tint = (n) => mix(f.card, f.accent, n);

  const panel = {
    card: [f.card, f.card],
    openCard: [f.card, f.card],
    selected: tint(0.1),
    line: f.border,
    tabLine: f.border,
    mutedPill: tint(0.12),
    strong: f.accent,
    strongEdge: f.accent,
    connector: f.connector,
    text: f.text,
    // 104 T002: the untold-stories list.
    solid: f.card,
    region: f.region,
    tile: f.tile,
    tileInk: f.accent,
    divider: f.divider,
    secondary: f.secondary,
    accent: f.accent,
    // 103 T015 fix: today's amber for a "Not shared" line, moved the least that reaches 4.5:1 on the card.
    warnText: adapt(AMBER_TEXT[dark ? 'dark' : 'white'], [f.card], 4.5, dark ? 1 : -1),
  };

  const te = {
    card: [f.card, f.card],
    selected: tint(0.1),
    border: f.border,
    chosenEdge: f.accent,
    pill: tint(0.14),
    filledPill: f.accent,
    onFilledPill: f.onAccent,
    emptySlot: dark ? mix(f.card, f.page, 0.5) : mix(f.page, f.border, 0.3),
    text: f.text,
    quiet: f.secondary,
    shadow: shadow('#000000', dark ? 0.3 : 0.06),
  };

  const picker = {
    row: f.card,
    rowLine: f.border,
    previewFill: f.page,
    previewLine: f.border,
    onButton: f.onAccent,
  };

  const calendar = {
    sheet: f.card,
    text: f.text,
    quiet: f.secondary,
    line: f.border,
    soft: tint(0.14),
    accent: f.accent,
    onAccent: f.onAccent,
  };

  const tabBar = {
    background: f.card,
    line: f.border,
    icon: f.secondary,
    label: f.secondary,
    activeIcon: f.accent,
    activeLabel: f.accent,
    activeTint: tint(0.12),
    badgeFill: tint(0.14),
    badgeInk: adapt(f.accent, [tint(0.14)], 4.5, dark ? 1 : -1),
  };

  return {
    page: f.page,
    script: f.text,
    shadow: shadow('#000000', 13 / 255),
    transparent: 'transparent',
    panel,
    te,
    picker,
    kinds: kindsFor(dark, f.card),
    calendar,
    tabBar,
    header: { title: f.text, calendar: { ...CALENDAR }, bell: { ...BELL } },
  };
}

export default screenStyleColours;
