/**
 * PeoplePicker (052 T015) -- choosing who a face really is, for "Move to someone else…" on the
 * person screen. As the website's FaceActions move picker:
 *
 * - The list is the other people (`GET /people`), named and unnamed, never the person whose screen
 *   this is. It is read fresh each time the picker opens.
 * - Fails closed: a list that could not be read, or came back in an unexpected shape, says so with
 *   Try again -- never "there is nobody else". That is said only after a list came back with nobody
 *   else in it. Never a raw server message.
 * - A second Try again while the list is being read asks once.
 * - Only the faces on or near the screen load: each row is a `ViewportTile` inside a
 *   `ViewportScrollView`, as in PeopleList.
 * - T016: the same picker chooses who to join into this person; the words are passed in.
 * - `onClosed` (T016) is told once the picker has *finished* closing, so a question asked after a
 *   pick is never raised while the sheet is still sliding away (iOS can silently drop an alert
 *   raised then). On iOS the sheet stays mounted, hidden, until the Modal's own `onDismiss` (or,
 *   should that never come, a short fallback); elsewhere it is taken away at once and `onClosed`
 *   follows after that. Opened again or taken away first: never told. Without `onClosed`, closed
 *   means gone at once, as before. (`useFinishedClosing`, shared with FaceActionsSheet.)
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Modal, ActivityIndicator,
} from 'react-native';
import { getPeople } from '../../api/PeopleApi';
import FaceTile from './FaceTile';
import { ViewportScrollView, ViewportTile } from '../media/ViewportLists';
import useFinishedClosing from './useFinishedClosing';
import { NO_NAME_TEXT, CANCEL_TEXT } from './PeopleList';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

export const PICKER_TITLE = 'Move this face to…';
export const PICKER_LOAD_FAILED_TEXT = "We couldn't load your people just now. Try again.";
export const PICKER_EMPTY_TEXT = 'There is nobody else to move this face to.';
const RETRY_TEXT = 'Try again';

const validPerson = (p) => p && typeof p === 'object' && typeof p.id === 'string' && p.id !== '';
const peopleOf = (v) => {
  const list = Array.isArray(v) ? v : (v && Array.isArray(v.people) ? v.people : null);
  return list && list.every(validPerson) ? list : null;
};

/**
 * @param {object} props
 * @param {boolean} props.visible
 * @param {string} props.excludeId the person whose screen this is (never offered)
 * @param {(person: object) => void} props.onPick
 * @param {() => void} props.onClose
 * @param {string} [props.title] the heading (default: moving a face)
 * @param {string} [props.emptyText] said when there is nobody else (default: moving a face)
 * @param {(name: string) => string} [props.pickLabel] what tapping a person does, for screen readers
 * @param {string} [props.closeLabel] what the backdrop does, for screen readers
 * @param {() => void} [props.onClosed] told once the picker has finished closing
 */
export default function PeoplePicker({
  visible, excludeId, onPick, onClose,
  title = PICKER_TITLE,
  emptyText = PICKER_EMPTY_TEXT,
  pickLabel = (name) => `Move to ${name}`,
  closeLabel = 'Close without moving this face',
  onClosed,
}) {
  const { palette } = useLook();
  const styles = useStyles();
  // { people: object[] | null, loading, failed }
  const [state, setState] = useState({ people: null, loading: false, failed: false });
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const openSeq = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  const { lingering, onDismiss } = useFinishedClosing(visible, onClosed);

  const read = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const seq = openSeq.current;
    setState((s) => ({ ...s, loading: true, failed: false }));
    try {
      const list = peopleOf(await getPeople());
      if (!mounted.current || seq !== openSeq.current) return;
      if (!list) throw new Error('unexpected body');
      setState({ people: list, loading: false, failed: false });
    } catch {
      if (!mounted.current || seq !== openSeq.current) return;
      setState({ people: null, loading: false, failed: true });
    } finally {
      if (seq === openSeq.current) inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    openSeq.current += 1;
    inFlight.current = false;
    setState({ people: null, loading: false, failed: false });
    read();
  }, [visible, read]);

  if (!visible && !lingering) return null;

  const others = state.people ? state.people.filter((p) => p.id !== excludeId) : null;

  let body;
  if (state.failed) {
    body = (
      <View style={styles.center}>
        <Text style={styles.error} accessibilityRole="alert">{PICKER_LOAD_FAILED_TEXT}</Text>
        <TouchableOpacity testID="people-picker-retry" accessibilityRole="button" onPress={read}>
          <Text style={styles.link}>{RETRY_TEXT}</Text>
        </TouchableOpacity>
      </View>
    );
  } else if (!others) {
    body = <ActivityIndicator style={styles.center} color={palette.primary} />;
  } else if (others.length === 0) {
    body = <Text style={styles.muted}>{emptyText}</Text>;
  } else {
    body = others.map((p) => (
      <ViewportTile key={p.id} testID={`people-picker-tile-${p.id}`}>
        <TouchableOpacity
          testID={`people-picker-${p.id}`}
          accessibilityRole="button"
          accessibilityLabel={pickLabel(p.name || NO_NAME_TEXT)}
          style={styles.row}
          onPress={() => onPick?.(p)}
        >
          <FaceTile
            testID={`people-picker-face-${p.id}`}
            mediaId={p.cover?.mediaId}
            box={p.cover?.boundingBox}
            size={44}
            style={styles.face}
          />
          <Text style={p.name ? styles.name : styles.noName}>{p.name || NO_NAME_TEXT}</Text>
        </TouchableOpacity>
      </ViewportTile>
    ));
  }

  return (
    <Modal
      testID="people-picker-modal"
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => onClose?.()}
      onDismiss={onDismiss}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          testID="people-picker-backdrop"
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          style={styles.backdrop}
          onPress={() => onClose?.()}
        />
        <View style={styles.sheet}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <ViewportScrollView style={styles.list}>{body}</ViewportScrollView>
          <TouchableOpacity testID="people-picker-cancel" accessibilityRole="button" onPress={() => onClose?.()}>
            <Text style={styles.link}>{CANCEL_TEXT}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((p) => ({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: p.overlaySoft },
  sheet: {
    backgroundColor: p.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32,
    maxHeight: '75%',
  },
  title: { fontSize: 17, fontWeight: '700', color: p.textInk, marginBottom: 8 },
  list: { flexGrow: 0 },
  row: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.lineSlate,
  },
  face: { borderRadius: 22, marginRight: 12 },
  name: { fontSize: 16, color: p.textInk },
  noName: { fontSize: 16, fontStyle: 'italic', color: p.textSlateMuted },
  center: { alignItems: 'center', marginVertical: 12 },
  error: { fontSize: 14, color: p.dangerStrong, textAlign: 'center' },
  muted: { fontSize: 14, color: p.textSlateMuted, marginVertical: 12, textAlign: 'center' },
  link: { fontSize: 15, fontWeight: '600', color: p.primaryText, paddingVertical: 10, textAlign: 'center' },
}));
