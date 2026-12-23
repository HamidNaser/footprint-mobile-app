/**
 * PlaceCard (077) -- one place in the Places list on the phone (FR-005, FR-008 to FR-010, FR-026).
 *
 * A horizontal card: the place's photo for the selected chip (cover, then the approved venue
 * picture, then a drawing; a failed one falls back to the next, FR-024), the full name (wrapping,
 * never cut off), the memory count, and -- under the text, as the phone has it -- up to four
 * overlapping round faces with "+N" and the number of people, plus a selection indicator. The
 * card never repeats the city or state (the tree above already says it). Under the card, one row
 * per year: the year, that year's faces and that year's count.
 *
 * Tapping the card passes the adapted place (all its memories); tapping a year row passes the
 * place and that year. Both are today's taps, unchanged (FR-007).
 *
 * `node` is the tree's place node (placesTree.buildPlacesTree): `place`, `count`, `years` (year
 * views), `contributors` ({ shown, total }) and `photos`.
 */
import React, { memo, useState } from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Avatar from '../Avatar';
import IWasHereIndicator from './IWasHereIndicator';
import PlacePicture from './PlacePicture';
import { makeStyles } from '../../theme/makeStyles';
import { usePlacesColours, placesColours } from './placesTheme';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const memoriesLabel = (n) => plural(n, 'memory', 'memories');
export const peopleLabel = (n) => plural(n, 'person', 'people');

/** A person's face: their photo, or (no photo, or it failed to load) a round initial badge. */
const Face = memo(({ person, size, style }) => {
  const [failed, setFailed] = useState(false);
  const dim = { width: size, height: size, borderRadius: size / 2 };
  if (person.avatar && !failed) {
    return <Image source={{ uri: person.avatar }} style={[dim, style]} onError={() => setFailed(true)} />;
  }
  // Avatar draws the initial, or "?" when there is no name either (edge case: never blank).
  return <Avatar src={null} name={person.name || ''} size={size} style={style} />;
});

/** Up to `max` overlapping faces, then "+N" for the rest of `total`. */
export const FaceStack = memo(({ people, total, size = 26, max = 4 }) => {
  const styles = useStyles();
  const shown = (people || []).slice(0, max);
  const extra = Math.max((total ?? (people || []).length) - shown.length, 0);
  return (
    <View style={styles.faceStack}>
      {shown.map((person, i) => (
        <Face
          key={person.userId || i}
          person={person}
          size={size}
          style={[styles.face, i > 0 && { marginLeft: -size / 3 }, { zIndex: shown.length - i }]}
        />
      ))}
      {extra > 0 ? (
        <View style={[styles.face, styles.more, { width: size, height: size, borderRadius: size / 2, marginLeft: shown.length ? -size / 3 : 0 }]}>
          <Text style={styles.moreText}>+{extra}</Text>
        </View>
      ) : null}
    </View>
  );
});

const YearRow = memo(({ place, view, onYearPress, last = false }) => {
  const styles = useStyles();
  return (
    <TouchableOpacity
      testID={`place-year-${place.id}-${view.year}`}
      style={[styles.yearRow, last && styles.yearRowLast]}
      onPress={() => onYearPress(place, view.year)}
      accessibilityRole="button"
      accessibilityLabel={`${view.year}, ${memoriesLabel(view.count)}`}
    >
      <Text style={styles.yearLabel}>{view.year}</Text>
      <View style={styles.yearFaces}>
        <FaceStack people={view.people || []} total={(view.people || []).length} size={22} />
      </View>
      <Text style={styles.yearCount}>{memoriesLabel(view.count)}</Text>
    </TouchableOpacity>
  );
});

function PlaceCard({ node, isSelected = false, onPress, onYearPress, inset = 0 }) {
  const { PRIMARY_TEXT, TEXT_MUTED } = usePlacesColours();
  const styles = useStyles();
  const { place, count, years = [], contributors = { shown: [], total: 0 }, photos = [] } = node;
  const id = place.id;

  return (
    <View style={[styles.container, { marginLeft: inset }]}>
      <TouchableOpacity
        testID={`place-card-${id}`}
        style={[styles.card, isSelected && styles.cardSelected]}
        onPress={() => onPress(place)}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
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
          {/* On the phone the faces sit under the text, so the name keeps the full width (FR-026). */}
          <View testID={`place-card-faces-${id}`} style={styles.facesRow}>
            <FaceStack people={contributors.shown} total={contributors.total} />
            <Text style={styles.people}>{peopleLabel(contributors.total)}</Text>
          </View>
        </View>

        {isSelected ? (
          <View testID={`place-card-selected-${id}`} style={styles.indicator}>
            <Ionicons name="checkmark-circle" size={20} color={PRIMARY_TEXT} />
          </View>
        ) : (
          <View style={styles.indicator}>
            <Ionicons name="chevron-forward" size={18} color={TEXT_MUTED} />
          </View>
        )}
      </TouchableOpacity>

      {years.length ? (
        <View style={styles.years}>
          {years.map((view, i) => (
            <YearRow key={view.year} place={place} view={view} onYearPress={onYearPress} last={i === years.length - 1} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default memo(PlaceCard);

const useStyles = makeStyles((p) => {
  const { PRIMARY_COLOR, PRIMARY_TEXT, SURFACE_COLOR, TEXT_COLOR, TEXT_MUTED } = placesColours(p);
  return {
  container: { marginBottom: 4 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SURFACE_COLOR,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: p.primaryWash,
    padding: 10,
  },
  // 077 T044 (FR-030): the selected place has an outline in the primary colour, on its own surface.
  cardSelected: { borderColor: PRIMARY_COLOR },
  photoWrap: { marginRight: 12 },
  // The picture's paper sits on the card, so it takes the on-panel fill (visible on Dark).
  photo: { width: 72, height: 72, borderRadius: 10, backgroundColor: p.fillPaperOnPanel },
  iWasHere: { position: 'absolute', bottom: -4, right: -6 },
  textColumn: { flex: 1 },
  name: { fontSize: 15, fontWeight: '600', color: TEXT_COLOR },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  count: { fontSize: 13, fontWeight: '500', color: PRIMARY_TEXT },
  facesRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 8 },
  people: { fontSize: 12, color: TEXT_MUTED },
  indicator: { width: 26, alignItems: 'flex-end' },
  faceStack: { flexDirection: 'row', alignItems: 'center' },
  face: { borderWidth: 2, borderColor: p.surfaceEdge },
  more: { backgroundColor: p.lineGrey, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: 10, fontWeight: '500', color: TEXT_MUTED },
  years: {
    marginLeft: 20,
    marginTop: 2,
    borderLeftWidth: 1.5,
    borderLeftColor: p.primaryWash,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingLeft: 12,
    paddingRight: 8,
    // 077 T044 (FR-030): a hairline between year rows, none under the last.
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.primaryWash,
    gap: 10,
  },
  yearRowLast: { borderBottomWidth: 0 },
  yearLabel: { fontSize: 13, fontWeight: '500', color: TEXT_COLOR, minWidth: 40 },
  yearFaces: { flex: 1 },
  yearCount: { fontSize: 12, color: TEXT_MUTED },
  };
});
