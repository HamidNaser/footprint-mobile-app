/**
 * PlaceCard (077, 079) -- one place in the Places list on the phone (077 FR-005, FR-008 to FR-010;
 * 079 FR-004 to FR-006, FR-018, FR-019).
 *
 * A flat row: the place's photo for the selected chip (cover, then the approved venue picture, then
 * a drawing; a failed one falls back to the next, 077 FR-024), the full name (wrapping, never cut
 * off), the memory count, and at the right end up to four small overlapping round faces with "+N".
 * The number of people is not written on the row and there is no arrow (079 FR-004); the number
 * stays in the spoken label (research R5). The card never repeats the city or state.
 *
 * Only the selected place shows its years (079 FR-006): it is a white card with a soft shadow in
 * the palette's primary colour, holding the row and, under it, one soft rounded bar per year -- the year, that
 * year's faces and count. A place that is not selected renders no year rows at all, so they cannot
 * be reached by a screen reader (FR-018). No outlines, side lines or hairlines (FR-019).
 *
 * The places of an open city sit together in one soft tray (`PlaceTray`, 079 FR-003): a lighter
 * rounded shape on the panel, indented as the city's children. Every tappable row -- the place row
 * and each year row -- is at least 44 points tall (FR-020).
 *
 * Tapping the card passes the adapted place (all its memories); tapping a year row passes the
 * place and that year. Both are today's taps, unchanged (FR-007).
 *
 * `node` is the tree's place node (placesTree.buildPlacesTree): `place`, `count`, `years` (year
 * views), `contributors` ({ shown, total }) and `photos`.
 */
import React, { memo, useState } from 'react';
import { View, Text, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Avatar from '../Avatar';
import IWasHereIndicator from './IWasHereIndicator';
import PlacePicture from './PlacePicture';
import { makeStyles } from '../../theme/makeStyles';
import { usePlacesColours, placesColours } from './placesTheme';

// The ring that keeps overlapping faces apart: drawn as a padding of the surface colour around the
// face (079 FR-019: no border widths in the panel).
const RING = 2;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const memoriesLabel = (n) => plural(n, 'memory', 'memories');
export const peopleLabel = (n) => plural(n, 'person', 'people');

/** A person's face: their photo, or (no photo, or it failed to load) a round initial badge. */
const Face = memo(({ person, size }) => {
  const [failed, setFailed] = useState(false);
  const dim = { width: size, height: size, borderRadius: size / 2 };
  if (person.avatar && !failed) {
    return <Image source={{ uri: person.avatar }} style={dim} onError={() => setFailed(true)} />;
  }
  // Avatar draws the initial, or "?" when there is no name either (edge case: never blank).
  return <Avatar src={null} name={person.name || ''} size={size} />;
});

/** Up to `max` overlapping faces, then "+N" for the rest of `total`. */
export const FaceStack = memo(({ people, total, size = 22, max = 4 }) => {
  const styles = useStyles();
  const shown = (people || []).slice(0, max);
  const extra = Math.max((total ?? (people || []).length) - shown.length, 0);
  const outer = size + RING * 2;
  const ring = { width: outer, height: outer, borderRadius: outer / 2 };
  const overlap = -size / 3;
  return (
    <View style={styles.faceStack}>
      {shown.map((person, i) => (
        <View
          key={person.userId || i}
          style={[styles.ring, ring, i > 0 && { marginLeft: overlap }, { zIndex: shown.length - i }]}
        >
          <Face person={person} size={size} />
        </View>
      ))}
      {extra > 0 ? (
        <View style={[styles.ring, ring, { marginLeft: shown.length ? overlap : 0 }]}>
          <View style={[styles.more, { width: size, height: size, borderRadius: size / 2 }]}>
            <Text style={styles.moreText}>+{extra}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
});

/**
 * 079 FR-003: the one soft tray that holds an open city's places -- a lighter rounded shape on the
 * panel, with no line. It takes the indent of the city's children (`inset`); the cards inside it
 * are not indented again.
 */
export function PlaceTray({ children, inset = 0, testID }) {
  const styles = useStyles();
  return <View testID={testID} style={[styles.tray, { marginLeft: inset }]}>{children}</View>;
}

const YearRow = memo(({ place, view, onYearPress }) => {
  const styles = useStyles();
  return (
    <TouchableOpacity
      testID={`place-year-${place.id}-${view.year}`}
      style={styles.yearRow}
      onPress={() => onYearPress(place, view.year)}
      accessibilityRole="button"
      accessibilityLabel={`${view.year}, ${memoriesLabel(view.count)}`}
    >
      <Text style={styles.yearLabel}>{view.year}</Text>
      <View style={styles.yearFaces}>
        <FaceStack people={view.people || []} total={(view.people || []).length} size={18} />
      </View>
      <Text style={styles.yearCount}>{memoriesLabel(view.count)}</Text>
    </TouchableOpacity>
  );
});

function PlaceCard({ node, isSelected = false, onPress, onYearPress, inset = 0 }) {
  const { PRIMARY_TEXT } = usePlacesColours();
  const styles = useStyles();
  const { place, count, years = [], contributors = { shown: [], total: 0 }, photos = [] } = node;
  const id = place.id;

  const row = (
    <TouchableOpacity
      testID={`place-card-${id}`}
      style={styles.card}
      onPress={() => onPress(place)}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      // 079 R5: the number of people is said, not written on the row.
      accessibilityLabel={`${place.name}, ${memoriesLabel(count)}, ${peopleLabel(contributors.total)}`}
    >
      <View style={styles.photoWrap}>
        <PlacePicture testID={`place-card-photo-${id}`} items={photos} style={styles.photo} />
        {place.iWasHere ? (
          <View style={styles.iWasHere}>
            <IWasHereIndicator iWasHere size="small" />
          </View>
        ) : null}
      </View>

      <View testID={`place-card-text-${id}`} style={styles.textColumn}>
        <Text style={styles.name}>{place.name}</Text>
        <View style={styles.countRow}>
          <Ionicons name="images-outline" size={13} color={PRIMARY_TEXT} />
          <Text style={styles.count}>{memoriesLabel(count)}</Text>
        </View>
      </View>

      {/* 079 FR-004: the faces sit at the right end; they never shrink into the name. */}
      <View testID={`place-card-faces-${id}`} style={styles.faces}>
        <FaceStack people={contributors.shown} total={contributors.total} />
      </View>
    </TouchableOpacity>
  );

  return (
    <View testID={`place-card-container-${id}`} style={[styles.container, { marginLeft: inset }]}>
      {isSelected ? (
        <View testID={`place-card-selected-${id}`} style={styles.selectedCard}>
          {row}
          {years.length ? (
            <View testID={`place-years-${id}`} style={styles.years}>
              {years.map((view) => (
                <YearRow key={view.year} place={place} view={view} onYearPress={onYearPress} />
              ))}
            </View>
          ) : null}
        </View>
      ) : row}
    </View>
  );
}

export default memo(PlaceCard);

const useStyles = makeStyles((p) => {
  const { PRIMARY_COLOR, PRIMARY_TEXT, SURFACE_COLOR, TEXT_COLOR, TEXT_MUTED, TRAY_COLOR } = placesColours(p);
  return {
  // 079 FR-003: the tray is a lighter shape on the panel's own colour; no line.
  tray: { backgroundColor: TRAY_COLOR, borderRadius: 18, padding: 4 },
  container: { marginBottom: 4 },
  // 079 FR-005: the selected place is a white card with a soft shadow in the palette's primary colour; it
  // holds the place row and the years. No outline.
  selectedCard: {
    backgroundColor: SURFACE_COLOR,
    borderRadius: 16,
    padding: 6,
    shadowColor: PRIMARY_COLOR,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  // 079 FR-004, FR-019: a flat row -- no outline and no fill of its own.
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 10,
    minHeight: 44, // FR-020: a touch target of at least 44 points
  },
  photoWrap: { marginRight: 12 },
  // The picture's paper sits on the card, so it takes the on-panel fill (visible on Dark).
  photo: { width: 56, height: 56, borderRadius: 16, backgroundColor: p.fillPaperOnPanel },
  iWasHere: { position: 'absolute', bottom: -4, right: -6 },
  // flex 1 with no minimum: the name takes the room the faces leave, and wraps inside it (SC-007).
  textColumn: { flex: 1 },
  name: { fontSize: 15, fontWeight: '600', color: TEXT_COLOR },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  count: { fontSize: 13, fontWeight: '500', color: PRIMARY_TEXT },
  faces: { marginLeft: 8, flexShrink: 0 },
  faceStack: { flexDirection: 'row', alignItems: 'center' },
  ring: { backgroundColor: p.surfaceEdge, padding: RING, alignItems: 'center', justifyContent: 'center' },
  // "+N" reads at 4.5:1 on its tint in both looks (FR-010).
  more: { backgroundColor: p.placesTint, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: 10, fontWeight: '500', color: TEXT_MUTED },
  // 079 FR-006: the years stack one under the other, each its own soft bar; no line beside or between.
  years: { marginTop: 4, gap: 6 },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.placesTint,
    borderRadius: 12,
    minHeight: 44, // FR-020
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 10,
  },
  yearLabel: { fontSize: 13, fontWeight: '600', color: TEXT_COLOR, minWidth: 40 },
  yearFaces: { flex: 1 },
  yearCount: { fontSize: 12, color: TEXT_MUTED },
  };
});
