/**
 * PeopleList (052 T012) -- the list of people inside PeopleScreen, with the meanings of the
 * website's `pages/Settings/People/PeopleGrid.jsx`:
 *
 * - Each person: the face the server chose as their cover (a face they confirmed, otherwise the
 *   biggest -- never worked out here), their name or "No name yet", "You" on the account holder
 *   and nothing more, and how many photos they are in. Shown in the order the server sent.
 * - Tap the person to open their photos. Name and Ignore are separate buttons beside it, never
 *   inside it, so a screen reader can reach each one.
 * - "Show ignored people" asks for the ignored ones; each can be brought back.
 * - Only the faces on or near the screen load: each row is a `ViewportTile`, so the screen must
 *   hold this list inside a `ViewportScrollView`.
 *
 * This component holds only the name being typed. Every change goes through the screen's
 * callbacks, which save it, say what happened and read the list again; nothing is kept on the
 * device.
 *
 * Props:
 *  - people            the people the server listed (named and unnamed), already checked.
 *  - showIgnored       whether the ignored people are asked for.
 *  - ignoredPeople     undefined while being read, null if the read failed, else the list.
 *  - busy              an action is running: every button is disabled.
 *  - onToggleIgnored() / onRetryIgnored()
 *  - onOpen(person)
 *  - onRename(person, name) -> Promise<true | false | null>: saved / could not save / not started.
 *  - onSetIgnored(person, ignore)
 *  - onWritingChange(isWriting)  true while a typed name differs from the saved one and is not
 *                                saved yet (049's "writing" refresh guard reads this, T014).
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import FaceTile from './FaceTile';
import { ViewportTile } from '../media/ViewportLists';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
import { makeStyles } from '../../theme/makeStyles';

const FACE_SIZE = 64;

// ---- Words --------------------------------------------------------------------------------------

export const ADD_NAME_TEXT = 'Add a name';
export const CHANGE_NAME_TEXT = 'Change name';
export const NO_NAME_TEXT = 'No name yet';
export const YOU_TEXT = 'You';
export const IGNORE_TEXT = 'Ignore';
export const BRING_BACK_TEXT = 'Bring back';
export const SAVE_TEXT = 'Save';
export const CANCEL_TEXT = 'Cancel';
export const SHOW_IGNORED = 'Show ignored people';
export const HIDE_IGNORED = 'Hide ignored people';
export const IGNORED_HEADING = 'Ignored people';
export const NAME_NOT_SAVED_TEXT = "We couldn't save that name. Try again.";
export const CHANGE_FAILED_TEXT = "We couldn't make that change. Try again.";
export const IGNORED_LOAD_FAILED_TEXT = "We couldn't load the ignored people. Try again.";
export const NO_IGNORED_TEXT = 'Nobody is ignored.';
const RETRY_TEXT = 'Try again';

export const photoCountText = (n) => {
  const count = Number(n || 0);
  return `${count.toLocaleString()} ${count === 1 ? 'photo' : 'photos'}`;
};
export const renamedText = (name) => `Saved the name ${name}.`;
export const ignoredText = (name) =>
  `${name || 'That person'} is now ignored. "${SHOW_IGNORED}" brings them back.`;
export const broughtBackText = (name) => `${name || 'That person'} is back in the list.`;

// ---- List ---------------------------------------------------------------------------------------

export default function PeopleList({
  people,
  showIgnored,
  ignoredPeople,
  busy,
  onToggleIgnored,
  onRetryIgnored,
  onOpen,
  onRename,
  onSetIgnored,
  onWritingChange,
}) {
  const { look, palette } = useLook();
  const styles = useStyles();
  // The one name being typed: { id, original, draft, error }. Never stored anywhere else.
  const [editing, setEditing] = useState(null);
  const saving = useRef(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const writing = !!editing && editing.draft !== editing.original;
  const writingCb = useRef(onWritingChange);
  writingCb.current = onWritingChange;
  useEffect(() => {
    writingCb.current?.(writing);
  }, [writing]);
  // Leaving the screen with a half-typed name lets go of "writing".
  useEffect(() => () => { writingCb.current?.(false); }, []);

  const startEditing = (person) => {
    if (busy || saving.current) return;
    // Another name is half-typed: keep it rather than silently dropping it.
    if (editing && editing.id !== person.id && editing.draft !== editing.original) return;
    const original = person.name || '';
    setEditing({ id: person.id, original, draft: original, error: null });
  };

  const save = async (person) => {
    if (!editing || editing.id !== person.id || saving.current) return;
    // An empty name is not sent: a name cannot be cleared from the phone.
    const trimmed = editing.draft.trim();
    // Nothing new to save (unchanged, or nothing but spaces): just put the name back.
    if (!trimmed || trimmed === (person.name || '')) {
      setEditing(null);
      return;
    }
    saving.current = true;
    let result;
    try {
      result = await onRename(person, trimmed);
    } finally {
      saving.current = false;
    }
    if (!mounted.current) return;
    if (result === true) setEditing(null);
    else if (result === false) {
      // Keep what she typed, and say it was not saved.
      setEditing((e) => (e && e.id === person.id ? { ...e, error: NAME_NOT_SAVED_TEXT } : e));
    }
  };

  const renderEditor = (person) => (
    <View style={styles.editor}>
      <TextInput
        testID={`person-name-input-${person.id}`}
        accessibilityLabel={`Name for ${person.name || NO_NAME_TEXT}`}
        style={styles.input}
        value={editing.draft}
        placeholder={ADD_NAME_TEXT}
        placeholderTextColor={placeholderColour({ look, palette })}
        autoFocus
        maxLength={100}
        returnKeyType="done"
        editable={!busy}
        onChangeText={(draft) => setEditing((e) => (e ? { ...e, draft } : e))}
        onSubmitEditing={() => save(person)}
      />
      <View style={styles.controls}>
        <TouchableOpacity
          testID={`person-name-save-${person.id}`}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => save(person)}
        >
          <Text style={[styles.link, busy && styles.disabled]}>{SAVE_TEXT}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID={`person-name-cancel-${person.id}`}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => { if (!saving.current) setEditing(null); }}
        >
          <Text style={[styles.link, busy && styles.disabled]}>{CANCEL_TEXT}</Text>
        </TouchableOpacity>
      </View>
      {editing.error ? (
        <Text testID={`person-name-error-${person.id}`} accessibilityRole="alert" style={styles.error}>
          {editing.error}
        </Text>
      ) : null}
    </View>
  );

  const renderPerson = (person, isIgnored) => {
    const label = person.name || NO_NAME_TEXT;
    const isEditing = editing && editing.id === person.id;
    return (
      <ViewportTile key={person.id} testID={`person-tile-${person.id}`}>
        <View testID={`person-row-${person.id}`} style={[styles.row, isIgnored && styles.ignoredRow]}>
          <TouchableOpacity
            testID={`person-open-${person.id}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            style={styles.open}
            onPress={() => onOpen(person)}
          >
            <FaceTile
              mediaId={person.cover?.mediaId}
              box={person.cover?.boundingBox}
              size={FACE_SIZE}
              accessibilityLabel={label}
              style={styles.face}
            />
            <View style={styles.texts}>
              <View style={styles.nameLine}>
                <Text style={person.name ? styles.name : styles.noName} numberOfLines={1}>{label}</Text>
                {person.isMe ? <Text style={styles.you}>{YOU_TEXT}</Text> : null}
              </View>
              <Text style={styles.count}>{photoCountText(person.photoCount)}</Text>
            </View>
          </TouchableOpacity>
          {isEditing ? renderEditor(person) : (
            <View style={styles.controls}>
              <TouchableOpacity
                testID={`person-edit-name-${person.id}`}
                accessibilityRole="button"
                accessibilityLabel={person.name ? `${CHANGE_NAME_TEXT} for ${person.name}` : ADD_NAME_TEXT}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => startEditing(person)}
              >
                <Text style={[styles.link, busy && styles.disabled]}>{person.name ? CHANGE_NAME_TEXT : ADD_NAME_TEXT}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID={isIgnored ? `person-bring-back-${person.id}` : `person-ignore-${person.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${isIgnored ? BRING_BACK_TEXT : IGNORE_TEXT} ${label}`}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => onSetIgnored(person, !isIgnored)}
              >
                <Text style={[styles.link, busy && styles.disabled]}>{isIgnored ? BRING_BACK_TEXT : IGNORE_TEXT}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ViewportTile>
    );
  };

  const renderIgnored = () => {
    if (!showIgnored) return null;
    if (ignoredPeople === undefined) return <ActivityIndicator style={styles.spinner} color={palette.primary} />;
    if (ignoredPeople === null) {
      // A failed read is never "nobody is ignored".
      return (
        <View style={styles.center}>
          <Text style={styles.muted}>{IGNORED_LOAD_FAILED_TEXT}</Text>
          <TouchableOpacity
            testID="people-ignored-retry"
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={onRetryIgnored}
          >
            <Text style={[styles.link, busy && styles.disabled]}>{RETRY_TEXT}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View testID="people-ignored-list">
        <Text style={styles.heading}>{IGNORED_HEADING}</Text>
        {ignoredPeople.length === 0
          ? <Text style={styles.muted}>{NO_IGNORED_TEXT}</Text>
          : ignoredPeople.map((p) => renderPerson(p, true))}
      </View>
    );
  };

  return (
    <View style={styles.card} testID="people-list">
      {people.map((p) => renderPerson(p, false))}
      <TouchableOpacity
        testID="people-show-ignored"
        accessibilityRole="button"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={onToggleIgnored}
      >
        <Text style={[styles.link, busy && styles.disabled]}>{showIgnored ? HIDE_IGNORED : SHOW_IGNORED}</Text>
      </TouchableOpacity>
      {renderIgnored()}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  card: { marginBottom: 12, padding: 16, borderRadius: 16, backgroundColor: p.surface },
  row: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.lineSlate },
  ignoredRow: { opacity: 0.6 },
  open: { flexDirection: 'row', alignItems: 'center' },
  face: { borderRadius: 12 },
  texts: { flex: 1, marginLeft: 12 },
  nameLine: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 16, fontWeight: '600', color: p.textInk, flexShrink: 1 },
  noName: { fontSize: 16, fontStyle: 'italic', color: p.textSlateMuted, flexShrink: 1 },
  you: { fontSize: 12, color: p.textSlateMuted, marginLeft: 8, paddingHorizontal: 6, borderRadius: 8, backgroundColor: p.primaryTintSoft },
  count: { fontSize: 13, color: p.textSlateMuted, marginTop: 2 },
  controls: { flexDirection: 'row', gap: 20, marginTop: 4 },
  editor: { marginTop: 8 },
  input: {
    fontSize: 16, borderWidth: 1, borderColor: p.lineSlateStrong, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8,
    color: p.textInk,
  },
  link: { fontSize: 15, fontWeight: '600', color: p.primaryText, paddingVertical: 8 },
  disabled: { opacity: 0.5 },
  error: { fontSize: 14, color: p.dangerStrong, marginTop: 4 },
  heading: { fontSize: 15, fontWeight: '600', color: p.textInk, marginTop: 12 },
  muted: { fontSize: 13, color: p.textSlateMuted, marginVertical: 8 },
  center: { alignItems: 'center', marginVertical: 12 },
  spinner: { marginVertical: 12 },
}));
