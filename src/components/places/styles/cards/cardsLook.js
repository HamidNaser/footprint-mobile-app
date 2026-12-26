/**
 * 082 T010: the Cards style's colours and styles, built once per look (White / Dark) and reused,
 * so a row re-render never builds new styles (2,000 places must not stall).
 *
 * Every colour comes from `placesStyleColours(themeName, 'cards')` (FR-007): the drawings'
 * surfaces (design record 5.2), shaded by CARDS_SHADE. The phone has no gradient library, so each
 * "top to bottom" surface is drawn flat in its top colour (rows: rowTop, open card: cardTop,
 * "View all": viewAllFrom, memories chip: memoriesChipTo, as "transparent" would not show it).
 * Sizes are design record 5.2 and 7: rows 56 min, radius 11, 4 apart; flag and seal 44; city
 * photo 46 x 44; address photo 66 x 45; open card photo 108 x 86; circles 24; year rows 45.
 */
import { StyleSheet } from 'react-native';
import { placesStyleColours } from '../../../../theme/placesStyleColours';
import { LOOKS } from '../../../../theme/LookProvider';

export const CIRCLE = 24;
const RING = 2;

const build = (c) => {
  const shadow = {
    shadowColor: c.strongEdge,
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  };
  const chevronCircle = {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: c.chevronCircle,
    alignItems: 'center',
    justifyContent: 'center',
  };
  return StyleSheet.create({
    list: { backgroundColor: c.panel, paddingHorizontal: 6, paddingVertical: 8, borderRadius: 14 },

    // A closed row: group or address. Bordered, rounded, soft shadow, 4 apart.
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 56,
      backgroundColor: c.rowTop,
      borderWidth: 1,
      borderColor: c.edge,
      borderRadius: 11,
      marginBottom: 4,
      ...shadow,
    },
    groupPress: { paddingVertical: 6, paddingLeft: 8, paddingRight: 6 },
    // The group pictures (44; a city photo 46 x 44), on the open card's paper colour.
    flag: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.cardTop },
    seal: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.cardTop },
    cityPhoto: { width: 46, height: 44, borderRadius: 8, backgroundColor: c.cardTop },
    picture: { marginRight: 10 },
    textColumn: { flex: 1, minWidth: 0 },
    groupName: { fontSize: 16, fontWeight: '600', color: c.text },
    countLine: { fontSize: 12, color: c.textSecondary, marginTop: 2 },
    chevronCircle,
    chevronZone: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

    // An address. The row / card holds the tappable part (photo + words) and the arrow beside it.
    card: { borderRadius: 11, marginBottom: 4, borderWidth: 1, ...shadow },
    cardClosed: { backgroundColor: c.rowTop, borderColor: c.edge },
    cardOpen: { backgroundColor: c.cardTop, borderColor: c.strongEdge },
    cardHead: { flexDirection: 'row', alignItems: 'center' },
    cardHeadOpen: { alignItems: 'flex-start' },
    placePress: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 56,
      paddingVertical: 6,
      paddingLeft: 6,
    },
    placePressOpen: { alignItems: 'flex-start', paddingTop: 6, paddingBottom: 8 },
    photoWrap: { marginRight: 10 },
    photo: { width: 66, height: 45, borderRadius: 8, backgroundColor: c.cardBottom },
    photoOpen: { width: 108, height: 86, borderRadius: 10, backgroundColor: c.cardBottom },
    iWasHere: { position: 'absolute', bottom: -4, right: -6 },
    placeName: { fontSize: 15, fontWeight: '600', color: c.text },
    placeNameOpen: { fontSize: 16 },
    placeCount: { fontSize: 12, color: c.textSecondary, marginTop: 2 },
    arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 4 },
    arrowOpen: { marginTop: 4 },

    // The open card's ONE row: circles | pin "City, State". Never wrapped.
    meta: { flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', minHeight: 44, paddingHorizontal: 10, paddingBottom: 8 },
    bar: { width: 1, height: 18, backgroundColor: c.strongEdge, marginHorizontal: 8 },
    city: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0 },
    cityText: { fontSize: 12, color: c.text, marginLeft: 3, flexShrink: 1 },

    // Circles: photo, else the initial; at most three, then "+N".
    circles: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
    ring: {
      width: CIRCLE + RING * 2,
      height: CIRCLE + RING * 2,
      borderRadius: (CIRCLE + RING * 2) / 2,
      padding: RING,
      backgroundColor: c.cardTop,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringOverlap: { marginLeft: -7 },
    face: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2 },
    more: {
      width: CIRCLE,
      height: CIRCLE,
      borderRadius: CIRCLE / 2,
      backgroundColor: c.chevronCircle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    moreText: { fontSize: 10, fontWeight: '600', color: c.text },

    // The years box and its rows.
    years: {
      backgroundColor: c.yearsBox,
      borderRadius: 10,
      marginHorizontal: 6,
      paddingHorizontal: 6,
    },
    yearRow: { flexDirection: 'row', alignItems: 'center', minHeight: 45, paddingRight: 2 },
    yearBody: { flex: 1, flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
    yearDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.edge },
    // The dot on one unbroken line: each row draws its piece of the line through its full height
    // (half on the first and last rows), so the pieces meet with no gap.
    rail: { width: 16, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', marginRight: 6 },
    railPiece: { position: 'absolute', width: 2, left: 7, top: 0, bottom: 0, backgroundColor: c.strongEdge },
    railFirst: { top: '50%' },
    railLast: { bottom: '50%' },
    railDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.viewAllTo },
    yearChip: {
      backgroundColor: c.yearChip,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 3,
      marginRight: 10,
    },
    yearChipText: { fontSize: 14, fontWeight: '700', color: c.text },
    yearSpacer: { flex: 1 },
    memoriesChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.memoriesChipTo,
      borderRadius: 8,
      paddingHorizontal: 7,
      paddingVertical: 3,
      marginLeft: 8,
    },
    memoriesChipText: { fontSize: 12, fontWeight: '600', color: c.onMemoriesChip, marginLeft: 4 },
    yearChevron: { width: 24, alignItems: 'center', marginLeft: 6 },

    // "View all memories from this place".
    viewAll: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
      borderRadius: 10,
      backgroundColor: c.viewAllFrom,
      margin: 6,
      paddingHorizontal: 12,
    },
    viewAllText: { fontSize: 14, fontWeight: '600', color: c.onViewAll, marginLeft: 8, flexShrink: 1 },
  });
};

const cache = {};

/** `{ colours, styles }` for a look; an unknown look reads as the first (White). */
export function cardsLook(themeName) {
  const look = LOOKS.includes(themeName) ? themeName : LOOKS[0];
  if (!cache[look]) {
    const colours = placesStyleColours(look, 'cards');
    cache[look] = { colours, styles: build(colours) };
  }
  return cache[look];
}
