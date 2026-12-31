/**
 * 082 T008 -- the Tree style's sizes and styles, one place.
 *
 * Colours come ONLY from `placesStyleColours(look, 'tree')` (the phone's White / Dark palette,
 * shaded by TREE_SHADE); fonts are the app's (no fontFamily, as everywhere in Places). Sizes follow
 * design-record 5.1 and section 7 (phone): indents 0 / 28 / 42 / 38, compact rows, 1.5pt lines,
 * 8pt dots, 26pt calendar circles, 5pt calendar dots, 44pt touch targets.
 */
import { StyleSheet } from 'react-native';
import { placesStyleColours } from '../../../../theme/placesStyleColours';
import { DEFAULT_LOOK } from '../../../../theme/LookProvider';

/** Left indents of the row wrappers (design-record section 7, phone). */
export const INDENT = Object.freeze({ country: 0, state: 28, city: 42, address: 38, tail: 0 });
/** The list's own side padding; every line / dot x below is measured from the list's edge. */
export const PAD_X = 6;
export const PAD_Y = 8;
/** x of the line leaving a country row (it has no dot: the line starts under the row). */
export const COUNTRY_LINE_X = 14;
/** A state's / city's dot sits this far left of the row's own left edge. */
export const DOT_GAP = 9;
export const DOT = 8;
export const LINE = 1.5;
/** The rounded corner where a line turns into its dot. */
export const CORNER = 8;
/** How far the corner's horizontal stroke runs past the dot's centre (hidden under the dot). */
export const CORNER_OVERRUN = 3;

export const CAL = 26; // calendar circle
export const YEAR_DOT = 5;
export const YEARS_PAD_X = 8; // inner years box side padding
export const CIRCLE = 24; // a person's circle
export const RING = 1.5;
/** How far each circle after the first overlaps its neighbour. */
export const CIRCLE_OVERLAP = 8;
/** Width of `n` overlapping circles (each CIRCLE across plus its ring). */
export const circlesWidth = (n) => n * (CIRCLE + RING * 2) - (n - 1) * CIRCLE_OVERLAP;
/** Room for three circles and the "+N" circle: the widest a people row gets. */
export const YEAR_CIRCLES_WIDTH = circlesWidth(4);

/** The look to draw: Dark, or else the default (White). */
export const lookOf = (themeName) => (themeName === 'dark' ? 'dark' : DEFAULT_LOOK);

const cache = {};

/** `{ c, s }`: the Tree colours and the StyleSheet for a look, built once per look. */
export function treeLook(themeName) {
  const look = lookOf(themeName);
  if (!cache[look]) {
    const c = placesStyleColours(look, 'tree');
    cache[look] = { c, s: StyleSheet.create(build(c)) };
  }
  return cache[look];
}

const build = (c) => ({
  list: { position: 'relative', backgroundColor: c.panel, borderRadius: 14, paddingHorizontal: PAD_X, paddingVertical: PAD_Y },

  // ---- group rows: filled, no outline, radius 10, 6 apart ----
  groupWrap: { marginBottom: 6 },
  group: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: c.groupRow, borderRadius: 10,
    paddingVertical: 4, paddingLeft: 10, paddingRight: 4, gap: 10,
  },
  groupCountry: { minHeight: 52 },
  groupState: { minHeight: 46 },
  groupCity: { minHeight: 44 },
  flag: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.calendarCircle },
  groupText: { flex: 1 },
  groupName: { fontSize: 15, fontWeight: '600', color: c.text },
  countryName: { fontSize: 16 },
  count: { fontSize: 12, color: c.textSecondary, marginTop: 1 },
  chevron: { width: 28, height: 44, alignItems: 'center', justifyContent: 'center' },

  // ---- address rows ----
  addressWrap: { marginBottom: 6 },
  closed: {
    flexDirection: 'row', alignItems: 'center', minHeight: 50, borderRadius: 10, borderWidth: 1,
    borderColor: c.yearsEdge, backgroundColor: c.addressRow, paddingLeft: 6, paddingRight: 2,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingVertical: 4 },
  photoWrap: { flexShrink: 0 },
  photo: { width: 50, height: 40, borderRadius: 7, backgroundColor: c.yearsBox },
  iWasHere: { position: 'absolute', bottom: -4, right: -6 },
  addressText: { flex: 1 },
  addressName: { flexShrink: 1, fontSize: 15, fontWeight: '600', color: c.text },
  // The arrow: 44 wide and 44 high by itself, no hitSlop (FR-019).
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },

  // ---- the open card: two shades (outer card, inner lighter years box) ----
  // No gradient library is installed (no expo-linear-gradient): the 135deg cardFrom -> cardTo
  // gradient is drawn as its first colour, with the border and the soft tinted shadow.
  card: {
    backgroundColor: c.cardFrom, borderRadius: 12, borderWidth: 1.5, borderColor: c.cardBorder, padding: 6,
    shadowColor: c.cardShadow, shadowOpacity: 1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2,
  },
  head: { flexDirection: 'row', alignItems: 'center', paddingBottom: 5, paddingLeft: 2 },
  years: {
    position: 'relative', backgroundColor: c.yearsBox, borderRadius: 8, borderWidth: 1, borderColor: c.yearsEdge,
    paddingHorizontal: YEARS_PAD_X,
  },
  yearRow: { flexDirection: 'row', alignItems: 'stretch', minHeight: 44 },
  calColumn: { width: CAL, justifyContent: 'center' },
  calCircle: {
    width: CAL, height: CAL, borderRadius: CAL / 2, backgroundColor: c.calendarCircle,
    alignItems: 'center', justifyContent: 'center',
  },
  yearBody: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 8, paddingVertical: 3 },
  // the thin divider runs from the text, not under the calendar column
  yearDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.yearsEdge },
  yearText: { flex: 1 },
  year: { fontSize: 15, fontWeight: '700', color: c.text },
  yearCircles: { width: YEAR_CIRCLES_WIDTH, flexDirection: 'row', alignItems: 'center' },
  yearChevron: { width: 28, alignItems: 'center', justifyContent: 'center' },
  yearLine: { position: 'absolute', left: YEARS_PAD_X + CAL / 2 - LINE / 2, width: LINE, backgroundColor: c.line },
  yearDot: {
    position: 'absolute', left: YEARS_PAD_X + CAL / 2 - YEAR_DOT / 2, width: YEAR_DOT, height: YEAR_DOT,
    borderRadius: YEAR_DOT / 2, backgroundColor: c.dotYears, zIndex: 1,
  },

  // ---- tree lines and dots (absolute siblings of the rows, in the list's coordinates) ----
  line: { position: 'absolute', width: LINE, backgroundColor: c.line, zIndex: 1 },
  corner: {
    position: 'absolute', borderLeftWidth: LINE, borderBottomWidth: LINE, borderColor: c.line,
    borderBottomLeftRadius: CORNER, zIndex: 1,
  },
  dot: {
    position: 'absolute', width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: c.dotTree, zIndex: 2,
  },

  // ---- people circles ----
  circles: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  circle: {
    width: CIRCLE + RING * 2, height: CIRCLE + RING * 2, borderRadius: CIRCLE / 2 + RING, padding: RING,
    alignItems: 'center', justifyContent: 'center',
  },
  circleOverlap: { marginLeft: -CIRCLE_OVERLAP },
  face: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2 },
  more: {
    width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, backgroundColor: c.yearsBox,
    alignItems: 'center', justifyContent: 'center',
  },
  moreText: { fontSize: 10, fontWeight: '700', color: c.text },
});
