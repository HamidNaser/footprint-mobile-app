/**
 * 098 T024/T027 (FR-007, FR-010, US3): the guess row shown on the author's OWN entry when the
 * server has worked out a place it did not ask the author about -- never anyone else's view of
 * the same entry (FR-010), and never for an entry that already has a real place (Acceptance
 * Scenario 6).
 *
 * <p>
 * <b>Visibility is driven purely by `entry.locationGuess` being present</b> -- there is
 * deliberately no viewer check here. 097's own contract (`contracts/phone-contract.md`,
 * `specs/097-trip-locations-backend`) already guarantees "No `locationGuess` field appears for
 * anyone else, for an entry that has a real place, for a dismissed guess, or for a sealed
 * entry" -- so a non-author viewer's own entry object never carries the field at all, and this
 * row needs no authorship check to keep FR-010/SC-003 true. See `JournalComposeModal.js`'s own
 * wiring, which only ever opens on the signed-in user's own entries in the first place.
 * </p>
 *
 * <p>
 * <b>"Not shown offline" (edge case)</b> holds the same way: `locationGuess` is "Shown, never
 * stored on the phone" (`data-model.md`), so a cached/local entry object simply has no such
 * field until a fresh server read supplies one -- nothing here needs to know whether the read
 * was fresh or stale.
 * </p>
 *
 * <p>
 * <b>Three plain icons directly on the row, no menu, no pop-up (FR-007).</b> Matches the
 * `TouchableOpacity` + `Ionicons` convention used throughout this codebase for an inline
 * icon-button (e.g. `CaptureScreen.js`'s own edit-meta rows, `EventDetailScreen.js`'s edit/
 * delete icons) -- never a `Modal`/menu surface.
 * </p>
 *
 * <p>
 * <b>Confirm/change/remove are stubs here (Task 14's own job).</b> This task (T024/T027) builds
 * only the row's display and visibility; the actions that make the three icons actually confirm,
 * open the full-page picker, or remove the guess through the server are wired by a later task.
 * `onConfirm`/`onChange`/`onRemove` are optional props, called with no arguments on press and
 * otherwise a no-op, so a parent that does not yet exist can wire them later without this file
 * changing shape.
 * </p>
 */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

// 098 T028 will move these into `components/timeline/tripLocationWording.js` (T032) for the
// forbidden-occasion-word check (FR-014); kept local, exported, for now -- the same pattern
// `AddedLaterMark.js` uses for its own single string.
export const LOCATION_GUESS_WORD = 'guess';
export const LOCATION_GUESS_ONLY_YOU_TEXT = 'Only you can see this guess';

function guessLabel(guess) {
  const place = guess?.name || null;
  return place ? `${place} · ${LOCATION_GUESS_WORD}` : LOCATION_GUESS_WORD;
}

export default function LocationGuessRow({ guess, onConfirm, onChange, onRemove }) {
  const styles = useStyles();
  const { palette } = useLook();

  // Acceptance Scenario 6 / FR-007 ("when the server gives one"): no `locationGuess`, no row --
  // this is the row's whole visibility rule, see this file's own header for why no further
  // (authorship/offline) check belongs here.
  if (!guess) return null;

  return (
    <View testID="location-guess-row" style={styles.container}>
      <View style={styles.row}>
        <Ionicons name="location-outline" size={20} color={palette.textMuted} />
        <Text style={styles.placeText} numberOfLines={1} testID="location-guess-label">
          {guessLabel(guess)}
        </Text>

        <View style={styles.icons}>
          <TouchableOpacity
            testID="location-guess-confirm"
            accessibilityRole="button"
            accessibilityLabel="Confirm place"
            style={styles.iconButton}
            onPress={() => onConfirm?.()}
          >
            <Ionicons name="checkmark-circle-outline" size={20} color={palette.textLabel} />
          </TouchableOpacity>
          <TouchableOpacity
            testID="location-guess-change"
            accessibilityRole="button"
            accessibilityLabel="Change place"
            style={styles.iconButton}
            onPress={() => onChange?.()}
          >
            <Ionicons name="create-outline" size={20} color={palette.textLabel} />
          </TouchableOpacity>
          <TouchableOpacity
            testID="location-guess-remove"
            accessibilityRole="button"
            accessibilityLabel="Remove place"
            style={styles.iconButton}
            onPress={() => onRemove?.()}
          >
            <Ionicons name="trash-outline" size={20} color={palette.textLabel} />
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.onlyYouLine} testID="location-guess-only-you">
        {LOCATION_GUESS_ONLY_YOU_TEXT}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  placeText: {
    flex: 1,
    color: p.textLabel,
    fontSize: 14,
  },
  icons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  onlyYouLine: {
    marginTop: 2,
    color: p.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
  },
}));
