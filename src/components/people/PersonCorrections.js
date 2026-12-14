/**
 * PersonCorrections (052 T015) -- putting mistakes right on one person's faces, for
 * `screens/FacePersonScreen`.
 *
 * Meanings kept from the website's `pages/Settings/People/PersonView.jsx` and `FaceActions.jsx`:
 *
 * - **One face:** "This is {name}" (confirm), "Not this person" (reject) and "Move to someone
 *   else…" (reassign, to a person chosen in `PeoplePicker`). On the phone these sit in a small
 *   sheet that opens when a face is tapped (`FaceActionsSheet`).
 * - **Ticked faces:** "Split into a new person" and "Not this person" for all of them
 *   (`TickedFacesBar`).
 * - **Each face is changed on its own** (`PATCH /faces/{id}`, a few at a time), and a change counts
 *   as done only when the server's answer shows it was recorded -- the website's rule. So when some
 *   ticked faces could not be changed, the screen can say how many worked and how many did not.
 *
 * The requests, the one-at-a-time guard and what is read again afterwards belong to the screen;
 * these pieces only collect what was asked and say what happened. Never a raw server message.
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { updateFace } from '../../api/PeopleApi';
import { CANCEL_TEXT } from './PeopleList';

const PRIMARY_COLOR = '#4361ee';
const DANGER = '#dc2626';
/** How many faces are changed at once (the website's FACE_ACTION_CONCURRENCY). */
const FACE_CHANGE_CONCURRENCY = 4;
const ATTRIBUTED = ['auto', 'confirmed'];

// ---- Words --------------------------------------------------------------------------------------

const who = (name) => name || 'this person';

export const confirmFaceText = (name) => `This is ${who(name)}`;
export const REJECT_FACE_TEXT = 'Not this person';
export const MOVE_FACE_TEXT = 'Move to someone else…';
export const TICK_FACES_TEXT = 'Tick faces';
export const STOP_TICKING_TEXT = 'Stop ticking';
export const splitText = (n) => `Split into a new person (${n})`;
export const rejectTickedText = (n) => `Not this person (${n})`;

export const confirmedText = (name) => `Confirmed: that face is ${who(name)}.`;
export const rejectedText = (n, name) => (n === 1
  ? `That face is no longer listed as ${who(name)}.`
  : `${n} faces are no longer listed as ${who(name)}.`);
export const movedText = (name) => `Moved that face to ${name || 'someone with no name yet'}.`;
/** Some ticked faces could not be changed: how many worked and how many did not. */
export const countedText = (changed, failed) => `${changed} changed, ${failed} couldn't be changed. Those are still ticked.`;
export const FACE_CHANGE_FAILED_TEXT = "We couldn't change that face. Try again.";
export const SPLIT_FAILED_TEXT = "We couldn't split those faces into a new person. Try again.";
export const SPLIT_NOT_OPENED_TEXT = 'The faces are now a new person. Find them in your list of people to name them.';

// ---- Changing faces -----------------------------------------------------------------------------

/** Whether the server's answer shows the change was recorded (the website's FACE_ACTIONS rules). */
const RECORDED = {
  confirm: (f, personId) => f.personId === personId && f.assignment === 'confirmed',
  reject: (f, personId) => !(f.personId === personId && ATTRIBUTED.includes(f.assignment)),
  reassign: (f, personId, targetId) => f.personId === targetId,
};

/**
 * Change each face on its own, a few at a time.
 * @param {string[]} faceIds
 * @param {'confirm'|'reject'|'reassign'} action
 * @param {string} personId the person whose screen this is
 * @param {string} [targetId] reassign only: who the face moves to
 * @returns {Promise<{ changed: string[], failed: string[] }>} in no particular order
 */
export async function runFaceChanges(faceIds, action, personId, targetId) {
  const change = action === 'reassign' ? { action, personId: targetId } : { action };
  const changed = [];
  const failed = [];
  let next = 0;
  const lane = async () => {
    while (next < faceIds.length) {
      const id = faceIds[next];
      next += 1;
      try {
        // eslint-disable-next-line no-await-in-loop
        const updated = await updateFace(id, change);
        const ok = !!updated && typeof updated === 'object' && RECORDED[action](updated, personId, targetId);
        (ok ? changed : failed).push(id);
      } catch {
        failed.push(id);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(FACE_CHANGE_CONCURRENCY, faceIds.length) }, lane));
  return { changed, failed };
}

// ---- One face: the sheet ------------------------------------------------------------------------

function SheetButton({ testID, label, action, busy, danger }) {
  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!busy }}
      disabled={!!busy}
      style={[styles.sheetButton, busy && styles.disabled]}
      onPress={() => { if (!busy) action?.(); }}
    >
      <Text style={[styles.sheetLabel, danger && styles.danger]}>{label}</Text>
    </TouchableOpacity>
  );
}

/**
 * What can be done with one face.
 * @param {{ visible: boolean, displayName: string, busy?: boolean, onConfirm, onReject, onMove, onClose }} props
 *   displayName is the person's name, or '' when they have none yet.
 */
export function FaceActionsSheet({ visible, displayName, busy, onConfirm, onReject, onMove, onClose }) {
  if (!visible) return null;
  const close = () => { if (!busy) onClose?.(); };
  return (
    <Modal testID="face-actions-modal" visible transparent animationType="slide" onRequestClose={close}>
      <View style={styles.overlay}>
        <TouchableOpacity
          testID="face-actions-backdrop"
          accessibilityRole="button"
          accessibilityLabel="Close without changing this face"
          style={styles.backdrop}
          onPress={close}
        />
        <View style={styles.sheet}>
          <Text accessibilityRole="header" style={styles.title}>This face</Text>
          <SheetButton testID="face-confirm" label={confirmFaceText(displayName)} action={onConfirm} busy={busy} />
          <SheetButton testID="face-reject" label={REJECT_FACE_TEXT} action={onReject} busy={busy} danger />
          <SheetButton testID="face-move" label={MOVE_FACE_TEXT} action={onMove} busy={busy} />
          <SheetButton testID="face-actions-cancel" label={CANCEL_TEXT} action={close} />
        </View>
      </View>
    </Modal>
  );
}

// ---- Ticked faces: the bar ----------------------------------------------------------------------

/**
 * Split and "Not this person" for the ticked faces.
 * @param {{ count: number, busy?: boolean, onSplit, onReject }} props
 */
export function TickedFacesBar({ count, busy, onSplit, onReject }) {
  const off = !!busy || count === 0;
  const fire = (fn) => () => { if (!off) fn?.(); };
  return (
    <View style={styles.bar}>
      <TouchableOpacity
        testID="ticked-split"
        accessibilityRole="button"
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={fire(onSplit)}
      >
        <Text style={[styles.link, off && styles.disabled]}>{splitText(count)}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        testID="ticked-reject"
        accessibilityRole="button"
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={fire(onReject)}
      >
        <Text style={[styles.link, styles.danger, off && styles.disabled]}>{rejectTickedText(count)}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32,
  },
  title: { fontSize: 17, fontWeight: '700', color: '#1a1a2e', marginBottom: 8 },
  sheetButton: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e2e8f0' },
  sheetLabel: { fontSize: 16, fontWeight: '600', color: PRIMARY_COLOR },
  bar: { marginTop: 8, alignItems: 'center' },
  link: { fontSize: 15, fontWeight: '600', color: PRIMARY_COLOR, paddingVertical: 8 },
  danger: { color: DANGER },
  disabled: { opacity: 0.5 },
});
