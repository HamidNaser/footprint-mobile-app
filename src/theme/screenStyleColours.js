/**
 * 084 T009: every colour of the New screen frame, for one look and one cover colour (the brief's
 * "Exact look" tables and common.md sections 6 and 13).
 *
 *   screenStyleColours(look, c) -> { page, script, shadow, transparent, panel, te, picker, header }
 *
 * - `look` is the app's 'white' | 'dark' (anything else reads White); `c` the cover colour hex
 *   (`useCoverColour()`; an unusable value reads the website's default blue).
 * - `a` = the hue of `c` at 65% saturation, 55% lightness. "X N%" = N% of X mixed with the base,
 *   in sRGB, rounded once at the end. The web's `color-mix` / `hsl(from ...)`, computed here
 *   because React Native has neither (research R8).
 * - `panel` (Home, Journal, Family, Friends) has the approved drawing's k = 0.7 already applied
 *   (the amounts below are the table's: 22 x k = 15.4, 44 x k = 30.8, ...). `te` (Timeline,
 *   Events) is full strength; its Dark base is #141a26.
 * - Dark panel card is drawn solid, so `card` is [x, x]; `openCard` is not drawn on Dark and is
 *   the card (brief: assumption). Dark strong edge is `c` 70% on #1b2230 (brief: assumption).
 *   Dark filled pill and its text use the White values (the brief gives no Dark value).
 * - Connecting lines are `c` 55% with WHITE on both looks (common.md 13).
 * - Shadows are React Native shadow style objects (colour, opacity, offset, radius) to spread
 *   into a style; no `elevation`, so Android draws none (the drawing's shadow is 5% black).
 *
 * - `picker` (Settings > Screen styles, brief "Screen styles picker"): option rows are white
 *   (Dark: the panel card), unpicked rows have a 1px #0000001a line (Dark: the panel line); the
 *   preview box is #f3f1ee (Dark: the card) with a 1px #0001 edge; the button's words are white.
 *   The picked row's border and the button fill are `c` itself.
 *
 * Pure; no React. The only place the frame's colour values and 'transparent' live.
 */
import { DEFAULT_LOOK_COLOUR } from './lookColours';
import { contrastRatio } from './journalLook';

const WHITE = '#ffffff';
const HEX6 = /^#[0-9a-f]{6}$/i;

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

/** `n` (0..1) of `colour` mixed into `base`; both hex or [r, g, b]. Unrounded. */
function mixRaw(base, colour, n) {
  const b = typeof base === 'string' ? toRgb(base) : base;
  const c = typeof colour === 'string' ? toRgb(colour) : colour;
  return b.map((v, i) => v + (c[i] - v) * n);
}
const mix = (base, colour, n) => toHex(mixRaw(base, colour, n));

/** The hue of `hex` at 65% saturation and 55% lightness, as unrounded [r, g, b] (0..255). */
function accentOf(hex) {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = 0.65;
  const l = 0.55;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - chroma / 2;
  const sector = Math.floor(h / 60) % 6;
  const [r1, g1, b1] = [
    [chroma, x, 0], [x, chroma, 0], [0, chroma, x], [0, x, chroma], [x, 0, chroma], [chroma, 0, x],
  ][sector];
  return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255];
}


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

// Content-type marks (FR-015): muted, independent of the cover. Starting points are the designer's.
const KIND_WHITE = { photo: '#397d58', text: '#486e9e', audio: '#85649c', video: '#ac792c' };
const DARK_INK = '#0a1424';

/**
 * The kind colours must not move with the cover, so they are checked against the cards of twelve
 * covers spread round the hue circle (the card is the one place the cover reaches them), not the
 * person's own card. Computed once per look.
 */
const HUE_COVERS = ['#ff0000', '#ff8000', '#ffff00', '#80ff00', '#00ff00', '#00ff80',
  '#00ffff', '#0080ff', '#0000ff', '#8000ff', '#ff00ff', '#ff0080'];
const kindBackgrounds = {};
function kindBackgroundsFor(dark) {
  const key = dark ? 'dark' : 'white';
  if (!kindBackgrounds[key]) {
    kindBackgrounds[key] = HUE_COVERS.flatMap((hue) => {
      const x = accentOf(hue);
      return dark
        ? [mix('#141a26', x, 0.154)]
        : [mix(WHITE, x, 0.098), mix(WHITE, x, 0.21)];
    });
  }
  return kindBackgrounds[key];
}

const shadow = (colour, opacity) => ({
  shadowColor: colour,
  shadowOpacity: opacity,
  shadowOffset: { width: 0, height: 1 },
  shadowRadius: 3,
});

const HEADER = {
  white: { title: '#4361ee' },
  dark: { title: '#8da2f7' },
};
const CALENDAR = { body: WHITE, edge: '#d9d9de', top: '#ff4d5e', rings: '#5b3b8c', star: '#ffb300' };
// Screen styles picker (brief): #0000001a and #0001 (= #00000011) written out in full.
const ROW_LINE = '#0000001a';
const PREVIEW_LINE = '#00000011';
const PREVIEW_FILL = '#f3f1ee';
const BELL = { body: '#ffb300', clapper: '#e8890c' };

export function screenStyleColours(look, c) {
  const dark = look === 'dark';
  const cover = typeof c === 'string' && HEX6.test(c.trim()) ? c.trim() : DEFAULT_LOOK_COLOUR;
  const a = accentOf(cover);

  // te set: full strength; base white, Dark #141a26.
  const teBase = dark ? '#141a26' : WHITE;
  const te = {
    card: [mix(teBase, a, 0.14), mix(teBase, a, 0.3)],
    selected: mix(teBase, a, 0.45),
    border: mix(teBase, a, 0.36),
    chosenEdge: mix(teBase, cover, 0.75),
    pill: mix(teBase, a, 0.45),
    filledPill: mix('#1a0a04', cover, 0.85),
    onFilledPill: WHITE,
    emptySlot: mix(teBase, a, 0.13),
    text: dark ? '#e8eef7' : mix('#1a0a04', cover, 0.35),
    quiet: dark ? '#9fb0c8' : mix('#4d4038', cover, 0.55),
    shadow: shadow(cover, 0.18),
  };

  let panel;
  if (dark) {
    const card = mix('#141a26', a, 0.154);
    panel = {
      card: [card, card],
      openCard: [card, card],
      selected: mix('#1b2230', a, 0.385),
      line: mix('#1b2230', a, 0.315),
      tabLine: mix('#1b2230', a, 0.315), // 096 T015
      mutedPill: mix('#1b2230', a, 0.28),
      strong: mix('#000000', a, 0.75),
      strongEdge: mix('#1b2230', cover, 0.7),
      connector: mix(WHITE, cover, 0.55),
      text: '#e8eef7',
    };
  } else {
    panel = {
      card: [mix(WHITE, a, 0.098), mix(WHITE, a, 0.21)],
      openCard: [mix(WHITE, a, 0.07), mix(WHITE, a, 0.14)],
      selected: mix(WHITE, a, 0.315),
      line: mix(WHITE, a, 0.308),
      tabLine: mix(WHITE, a, 0.252), // 096 T015
      mutedPill: mix(WHITE, a, 0.315),
      strong: mix('#1a0a04', cover, 0.88),
      strongEdge: mix(WHITE, cover, 0.7),
      connector: mix(WHITE, cover, 0.55),
      text: '#333333',
    };
  }

  const picker = dark
    ? { row: panel.card[0], rowLine: panel.line, previewFill: panel.card[0], previewLine: PREVIEW_LINE, onButton: WHITE }
    : { row: WHITE, rowLine: ROW_LINE, previewFill: PREVIEW_FILL, previewLine: PREVIEW_LINE, onButton: WHITE };

  // 102 T002: the New-only premium colours. Light looks darken a colour until it reads, Dark
  // looks lighten it, so the cover's own hue is kept in both.
  const dir = dark ? 1 : -1;
  const kinds = {};
  Object.keys(KIND_WHITE).forEach((k) => {
    kinds[k] = adapt(dark ? mix(KIND_WHITE[k], WHITE, 0.3) : KIND_WHITE[k], kindBackgroundsFor(dark), 3, dir);
  });
  const sheet = panel.card[0];
  const soft = mix(sheet, a, dark ? 0.3 : 0.2);
  const quiet = adapt(dark ? '#9fb0c8' : mix('#4d4038', cover, 0.55), [sheet, soft], 4.5, dir);
  let accent = adapt(mix(a, cover, 0.25), [sheet, soft], 3, dir);
  // Words drawn on the accent: white or dark ink, whichever reads; move the accent until one does.
  const onAccentOf = (x) => (contrastRatio(WHITE, x) >= contrastRatio(DARK_INK, x) ? WHITE : DARK_INK);
  for (let i = 0; i < 100 && contrastRatio(onAccentOf(accent), accent) < 4.5; i += 1) {
    accent = mix(accent, dark ? WHITE : '#000000', 0.03);
  }
  const calendar = {
    sheet,
    text: panel.text,
    quiet,
    line: panel.line,
    soft,
    accent,
    onAccent: onAccentOf(accent),
  };
  const barBg = dark ? mix('#0a1424', a, 0.1) : mix(WHITE, a, 0.04);
  const activeTint = mix(barBg, a, dark ? 0.3 : 0.2);
  const barInk = adapt(accent, [barBg, activeTint], 4.5, dir);
  const barQuiet = adapt(dark ? '#9fb0c8' : mix('#4d4038', cover, 0.55), [barBg], 4.5, dir);
  const tabBar = {
    background: barBg,
    line: panel.line,
    icon: barQuiet,
    label: barQuiet,
    activeIcon: barInk,
    activeLabel: barInk,
    activeTint,
  };

  const title = HEADER[dark ? 'dark' : 'white'].title;
  return {
    page: dark ? mix('#0a1424', a, 0.07) : mix(WHITE, a, 0.154),
    script: title,
    shadow: shadow('#000000', 13 / 255),
    transparent: 'transparent',
    panel,
    te,
    picker,
    kinds,
    calendar,
    tabBar,
    header: { title, calendar: { ...CALENDAR }, bell: { ...BELL } },
  };
}

export default screenStyleColours;
