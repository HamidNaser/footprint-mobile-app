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
 * wire. T009 only carries the `details` prop through the contract; nothing here reads it yet.
 *
 * Presentational, like `SaveAudienceSheet`: no fetching, no routing, no knowledge of why a row
 * is disabled beyond the `reason` string it is given.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Avatar from '../Avatar';

/** "Salma Haddad" -> "Salma"; an empty/missing name reads as "this person" (personMenuRules). */
function firstName(name) {
  return (name || '').split(' ')[0] || 'this person';
}

/** The label for a row's `kind` -- contract wording in `contracts/phone-screens.md`. */
function labelFor(kind, person) {
  switch (kind) {
    case 'viewProfile':
      return 'View profile';
    case 'viewDetails':
      return 'View details';
    case 'showFamily':
      return `Show ${firstName(person?.name)}'s family`;
    default:
      return '';
  }
}

/** Which prop callback a row's `kind` reports to, or `undefined` for `viewDetails` (T018). */
function callbackFor(kind, { onViewProfile, onShowFamily }) {
  switch (kind) {
    case 'viewProfile':
      return onViewProfile;
    case 'showFamily':
      return onShowFamily;
    default:
      return undefined;
  }
}

/**
 * @param {object} props
 * @param {boolean} props.visible
 * @param {{name?: string, avatar?: string, gender?: ('male'|'female')|null}} [props.person]
 * @param {{kind: 'viewProfile'|'viewDetails'|'showFamily', enabled: boolean,
 *   reason: (string|null)}[]} [props.rows] - from `menuFor`, in the order to draw them.
 * @param {*} [props.details] - carried for T018 (View details' content); unused here.
 * @param {() => void} [props.onViewProfile] - called for an enabled `viewProfile` row.
 * @param {() => void} [props.onShowFamily] - called for an enabled `showFamily` row.
 * @param {() => void} props.onClose - Cancel, the backdrop, or `onRequestClose` (Android Back).
 *   Nothing else changes on any of the three routes.
 */
export default function PersonSheet({
  visible,
  person,
  rows = [],
  // eslint-disable-next-line no-unused-vars -- carried for T018 (FR-019); not read yet.
  details,
  onViewProfile,
  onShowFamily,
  onClose,
}) {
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

            <View testID="person-sheet-header" style={styles.header}>
              <Avatar src={person?.avatar} name={person?.name} size={48} />
              <Text testID="person-sheet-name" style={styles.name}>
                {person?.name}
              </Text>
            </View>

            {rows.map((row) => {
              const label = labelFor(row.kind, person);
              const callback = callbackFor(row.kind, { onViewProfile, onShowFamily });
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
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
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
    backgroundColor: '#D1D1D6',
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
    color: '#1C1C1E',
  },
  row: {
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E5EA',
    backgroundColor: '#FFFFFF',
  },
  rowDisabled: {
    backgroundColor: '#F2F2F7',
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  rowLabelDisabled: {
    color: '#AEAEB2',
  },
  reason: {
    fontSize: 12,
    color: '#8E8E93',
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  cancel: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 8,
  },
  cancelLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#8E8E93',
  },
});

export { PersonSheet };
