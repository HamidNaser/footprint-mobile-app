/**
 * PersonSheet (038 T009) -- the ⋮ sheet for a person on the Family screen.
 *
 * FR-002: tapping ⋮ opens a sheet from the bottom with the person's name and photo, then the
 * choices, then **Cancel**; Cancel, a tap outside and the phone's Back close it with nothing
 * changed. Modelled structurally on `src/components/capture/SaveAudienceSheet.js`: an RN
 * `Modal` (`transparent`, `animationType="slide"`), the same backdrop-is-a-button pattern, and
 * the same three dismissal routes landing on one prop -- here `onClose`, there `onDismiss`.
 *
 * The choices themselves are **not decided here**. `src/screens/personMenuRules.js`'s `menuFor`
 * is the one place that decides what a person may do and why not (research R4); this component
 * only draws the `rows` it is handed -- `{ kind: 'viewProfile'|'viewDetails'|'showFamily',
 * enabled, reason }` -- as a label plus, when `reason` is set, that reason underneath, greyed.
 * A disabled row never calls its callback, whichever way its `onPress` is reached -- the same
 * belt-and-braces guard `SaveAudienceSheet` uses nowhere else needed it, because here the
 * decision ("can they?") and the control (a tap) are no longer the same object.
 *
 * `onViewProfile` and `onShowFamily` are the only callbacks: a `viewProfile` row calls
 * `onViewProfile`, a `showFamily` row calls `onShowFamily`, and a `viewDetails` row calls
 * neither. That is deliberate, not an omission -- FR-019/T018 renders "View details" **inside
 * this same sheet** from the `details` prop, so there is no "open details elsewhere" callback to
 * wire.
 *
 * **T018**: an enabled `viewDetails` row's tap swaps the sheet's own content for a details view
 * (name, photo, years, "Recorded by …", prototype `details-ibrahim`) -- it does not navigate, and
 * it does not call `onViewDetails` (there is none in the contract). The swap is local state
 * (`showingDetails`), reset to the menu every time the sheet opens (`visible` turning true) --
 * reopening the sheet, for the same person or a different one, always starts at the menu again;
 * the prototype shows no way back to it from the details view, only **Close**, which -- like
 * Cancel -- calls `onClose` and closes the whole sheet.
 *
 * Presentational, like `SaveAudienceSheet`: no fetching, no routing, no knowledge of why a row
 * is disabled beyond the `reason` string it is given.
 */

import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Avatar from '../Avatar';
import { BLOCK_ACTION, CHANGE_WORD_ROW, REMOVE_FAMILY_ROW, REMOVE_FRIEND_ROW } from '../requests/requestsWording';
import { makeStyles } from '../../theme/makeStyles';

/** "Salma Haddad" -> "Salma"; an empty/missing name reads as "this person" (personMenuRules). */
function firstName(name) {
  return (name || '').split(' ')[0] || 'this person';
}

/** The label for a row's `kind` -- contract wording in `contracts/phone-screens.md`. */
export function labelFor(kind, person) {
  switch (kind) {
    case 'viewProfile':
      return 'View profile';
    case 'viewDetails':
      return 'View details';
    case 'editBox':
      return 'Edit details';
    case 'suggestBox':
      return 'Suggest a correction';
    case 'joinedInto':
      return 'Joined into one person';
    case 'block':
      return BLOCK_ACTION;
    case 'changeWord':
      return CHANGE_WORD_ROW;
    case 'removeFamily':
      return REMOVE_FAMILY_ROW;
    case 'removeFriend':
      return REMOVE_FRIEND_ROW;
    case 'showFamily':
      return `Show ${firstName(person?.name)}'s family`;
    default:
      return '';
  }
}

/** Which prop callback a row's `kind` reports to, or `undefined` for `viewDetails` (T018). */
function callbackFor(kind, { onViewProfile, onShowFamily, onBlock, onChangeWord, onRemove, onEdit, onSuggest, onJoined }) {
  switch (kind) {
    case 'editBox':
      return onEdit;
    case 'suggestBox':
      return onSuggest;
    case 'joinedInto':
      return onJoined;
    case 'changeWord':
      return onChangeWord;
    case 'removeFamily':
    case 'removeFriend':
      return onRemove;
    case 'block':
      return onBlock;
    case 'viewProfile':
      return onViewProfile;
    case 'showFamily':
      return onShowFamily;
    default:
      return undefined;
  }
}

/**
 * "1908 – 1979" with both years known, "Died 1979" with only the death year, "Born 1908" with
 * only the birth year, or `null` with neither (FR-019; the spec's own two examples are the first
 * two -- "Born …" alone is not named there, but follows the same shape and is what the rest of
 * this screen already calls a lone birth year).
 */
function yearsLabel(birthYear, deathYear) {
  if (birthYear && deathYear) return `${birthYear} – ${deathYear}`;
  if (deathYear) return `Died ${deathYear}`;
  if (birthYear) return `Born ${birthYear}`;
  return null;
}

/**
 * T018's details view (FR-019, prototype `details-ibrahim`): a no-account relative's name,
 * photo if any, years, and who recorded them -- drawn in place of the menu, inside the same
 * sheet. `onClose` is the only way out of it (Close, the backdrop or the phone's Back); there is
 * no route back to the menu.
 */
function PersonDetails({ person, details, onClose }) {
  const styles = useStyles();
  const years = yearsLabel(details?.birthYear, details?.deathYear);
  const recordedBy = details?.recordedByFirstName;

  return (
    <View testID="person-sheet-details" style={styles.details}>
      <Avatar src={person?.avatar} name={person?.name} size={72} />
      <Text testID="person-sheet-details-name" style={styles.detailsName}>
        {person?.name}
      </Text>
      {years ? (
        <Text testID="person-sheet-details-years" style={styles.detailsYears}>
          {years}
        </Text>
      ) : null}
      {recordedBy ? (
        <Text testID="person-sheet-details-recorded-by" style={styles.detailsRecordedBy}>
          {`Recorded by ${recordedBy}`}
        </Text>
      ) : null}
      <TouchableOpacity
        testID="person-sheet-details-close-button"
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={styles.detailsClose}
        onPress={onClose}
      >
        <Text style={styles.detailsCloseLabel}>Close</Text>
      </TouchableOpacity>
    </View>
  );
}

/**
 * @param {object} props
 * @param {boolean} props.visible
 * @param {{name?: string, avatar?: string, gender?: ('male'|'female')|null}} [props.person]
 * @param {{kind: 'viewProfile'|'viewDetails'|'showFamily', enabled: boolean,
 *   reason: (string|null)}[]} [props.rows] - from `menuFor`, in the order to draw them.
 * @param {{birthYear?: (number|null), deathYear?: (number|null), recordedByFirstName?: string}}
 *   [props.details] - T018 (FR-019): the no-account relative's years and who recorded them,
 *   shown by an enabled `viewDetails` row's tap. `person.name`/`person.avatar` supply the name
 *   and photo -- `details` carries only what the menu's `person` shape does not.
 * @param {() => void} [props.onViewProfile] - called for an enabled `viewProfile` row.
 * @param {() => void} [props.onShowFamily] - called for an enabled `showFamily` row.
 * @param {() => void} [props.onBlock] - 039 T034: called for the `block` row.
 * @param {() => void} [props.onChangeWord] - 039 T056: called for the `changeWord` row.
 * @param {() => void} [props.onJoined] - 072 T024: called for the `joinedInto` row.
 * @param {() => void} [props.onSuggest] - 072 T027: called for the `suggestBox` row (a box someone else added).
 * @param {() => void} [props.onEdit] - 072 T015: called for the `editBox` row (the viewer's own hand-added box).
 * @param {() => void} [props.onRemove] - 039 T056: called for the `removeFamily` / `removeFriend` row.
 * @param {() => void} props.onClose - Cancel, the backdrop, `onRequestClose` (Android Back), or
 *   (T018) Close on the details view. Nothing else changes on any of these routes.
 */
export default function PersonSheet({
  visible,
  person,
  rows = [],
  details,
  onViewProfile,
  onShowFamily,
  onBlock,
  onChangeWord,
  onRemove,
  onEdit,
  onSuggest,
  onJoined,
  onClose,
}) {
  const styles = useStyles();
  // T018: which content the sheet shows -- the menu (rows + Cancel) or the details view a
  // `viewDetails` row's tap swaps in, inside this same sheet. Reset to the menu every time the
  // sheet opens: this component instance is reused across people (FamilyScreen renders one
  // `PersonSheet`, with `visible` toggling for whoever `menuPerson` is), so without this a second
  // person's sheet could silently open already showing the first person's details view.
  const [showingDetails, setShowingDetails] = useState(false);
  useEffect(() => {
    if (visible) setShowingDetails(false);
  }, [visible]);

  // Closed means nothing of it exists, same reasoning as SaveAudienceSheet: not a hidden
  // `Modal` still holding its subtree, and so nothing that could be reached while off screen.
  if (!visible) return null;

  return (
    <Modal
      testID="person-sheet-modal"
      visible={visible}
      transparent
      animationType="slide"
      // Android's back button. The one way out with no control on screen, and it must change
      // nothing more than the other two (FR-002).
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          testID="person-sheet-backdrop"
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.backdrop}
          onPress={onClose}
        />

        <View testID="person-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.handleRow}>
              <View style={styles.handle} />
            </View>

            {showingDetails ? (
              <PersonDetails person={person} details={details} onClose={onClose} />
            ) : (
              <>
                <View testID="person-sheet-header" style={styles.header}>
                  <Avatar src={person?.avatar} name={person?.name} size={48} />
                  <Text testID="person-sheet-name" style={styles.name}>
                    {person?.name}
                  </Text>
                </View>

                {rows.map((row) => {
                  const label = labelFor(row.kind, person);
                  const callback = callbackFor(row.kind, { onViewProfile, onShowFamily, onBlock, onChangeWord, onRemove, onEdit, onSuggest, onJoined });
                  const rowTestId = `person-sheet-row-${row.kind}`;

                  return (
                    <View key={row.kind}>
                      <TouchableOpacity
                        testID={rowTestId}
                        accessibilityRole="button"
                        accessibilityLabel={label}
                        accessibilityState={{ disabled: !row.enabled }}
                        disabled={!row.enabled}
                        style={[styles.row, !row.enabled && styles.rowDisabled]}
                        // A disabled row never reports upward, whichever way this is reached --
                        // the control (a tap) and the decision ("can they?") are no longer the
                        // same object, unlike SaveAudienceSheet's options, which are all enabled.
                        onPress={() => {
                          if (!row.enabled) return;
                          // T018: `viewDetails` swaps the sheet's own content, not a callback --
                          // there is no `onViewDetails` in the contract.
                          if (row.kind === 'viewDetails') {
                            setShowingDetails(true);
                            return;
                          }
                          callback?.();
                        }}
                      >
                        <Text style={[styles.rowLabel, !row.enabled && styles.rowLabelDisabled]}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                      {row.reason ? (
                        <Text testID={`${rowTestId}-reason`} style={styles.reason}>
                          {row.reason}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}

                <TouchableOpacity
                  testID="person-sheet-cancel-button"
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                  style={styles.cancel}
                  onPress={onClose}
                >
                  <Text style={styles.cancelLabel}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((p) => ({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: p.overlayLight,
  },
  sheet: {
    backgroundColor: p.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  handleRow: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: p.sheetHandle,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  name: {
    fontSize: 17,
    fontWeight: '700',
    color: p.textLabel,
  },
  row: {
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.surface,
  },
  rowDisabled: {
    backgroundColor: p.background,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.textLabel,
  },
  rowLabelDisabled: {
    color: p.iconMuted,
  },
  reason: {
    fontSize: 12,
    color: p.textMuted,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  // T018's details view (prototype `details-ibrahim`): centred, in place of the menu.
  details: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 24,
  },
  detailsName: {
    fontSize: 20,
    fontWeight: '700',
    color: p.textLabel,
    marginTop: 16,
    textAlign: 'center',
  },
  detailsYears: {
    fontSize: 15,
    color: p.textMuted,
    marginTop: 4,
  },
  detailsRecordedBy: {
    fontSize: 13,
    color: p.textMuted,
    marginTop: 20,
    textAlign: 'center',
  },
  detailsClose: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 16,
  },
  detailsCloseLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.primaryText,
  },
  cancel: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 8,
  },
  cancelLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: p.textMuted,
  },
}));

export { PersonSheet };
