/**
 * 033 T007/T020: the year page's caption (FR-006, following `029` FR-002-FR-005 -- see
 * `contracts/lifeline-captions.md` in `specs/029-personal-timeline`).
 *
 * <p>
 * `caption` is the shape every `GET /lifeline/{personId}/year/{year}` answer carries:
 * `{ text?: string, source: 'auto'|'own'|'off' }`. The API omits `text` entirely (never a
 * literal `null`) for `off` and for an `auto` year with no life events or trips to summarise --
 * this component treats a missing, blank or whitespace-only `text` the same way regardless of
 * `source`, so a malformed answer fails toward "say nothing" rather than toward a blank, marked
 * line.
 * </p>
 *
 * <ul>
 *   <li><b>`auto`</b> with text: the app's own line, marked
 *   {@link TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT} ("From your highlights") so it never reads as
 *   if the owner wrote it.</li>
 *   <li><b>`own`</b> with text: the owner's own words, unmarked.</li>
 *   <li><b>`off`</b>, or no usable text, or a `source` this file does not recognise: nothing at
 *   all -- never an empty, marked line standing in for a caption that is not there.</li>
 * </ul>
 *
 * <p>
 * <b>`off` wins over any stray `text`.</b> The contract guarantees `off` never carries one, but
 * this still checks `source === 'off'` before looking at `text` at all: "turned off" is a fact
 * about the row, and should not depend on this file also policing which fields a server answer
 * is allowed to combine.
 * </p>
 *
 * <h3>033 T020: owner editing (FR-006, FR-027)</h3>
 * <p>
 * <b>`isOwnTimeline`, a plain boolean prop (default `false`), gates every write affordance.</b>
 * Omitted, this component renders exactly what T007 left it rendering -- nothing above the
 * read-only line/badge, for anyone -- the same "omitted means a relative's Timeline" convention
 * `MomentRow.js`/`TripRow.js` already use. This is deliberately the *only* new prop needed to
 * turn editing on: no second "canEdit" flag is invented.
 * </p>
 * <p>
 * <b>Ported from the web's own, released `YearCaption.jsx`</b> (`029`, `git show
 * origin/main:src/pages/Timeline/components/YearCaption.jsx` in `foot-print-web`, never edited),
 * because FR-006 binds this phone build to follow `029` FR-002-FR-005 and the web is the one
 * place those are already verified. Three controls, never four: "Add a caption" (no displayable
 * text at all right now, i.e. `off` or an empty `auto` year), "Edit caption" + "Turn off caption"
 * together (some text -- auto or own -- is currently shown). <b>There is no separate "Clear"
 * button</b> -- FR-006's "clear (which brings the app's line back)" is reached by saving the
 * editor with the text emptied out, exactly as the web's own `handleSave` does it
 * (`trimmed ? setYearCaption(...) : clearYearCaption(...)`); "turn it off" is the separate,
 * one-click "Turn off caption" control, which suppresses the line entirely (own and auto alike)
 * until the owner writes or the app has something new to summarise.
 * </p>
 * <p>
 * <b>Failure handling (FR-027):</b> a failed save leaves `editing` true and `draft` untouched --
 * the typed words are simply never discarded, because nothing here closes the editor or resets
 * `draft` except a *successful* save. A failed "Turn off caption" has no local state to revert
 * (it never optimistically changed what is on screen), so it only has to say so.
 * </p>
 * <p>
 * <b>`onAfterWrite`, optional:</b> called with no arguments once a save/clear/turn-off write
 * succeeds -- the same "caller closes over `dropAndRefetchYear`" contract `MomentRow.js`/
 * `TripRow.js` already use (see their own headers), in place of the web's own direct
 * `refreshYear(personId, year)` import, which has no equivalent here. Left unwired, this is a
 * no-op; the write has already reached the server either way.
 * </p>
 * <p>
 * <b>Keyboard avoidance.</b> The editor wraps itself in a `KeyboardAvoidingView`
 * (`behavior={Platform.OS === 'ios' ? 'padding' : undefined}`), the same pattern
 * `EventFormScreen.js` already uses for its own text entry. Unlike that screen, this editor does
 * not own the whole screen -- it sits inside `TimelineScreen.js`'s own year-page `ScrollView` --
 * so how much it actually helps on a real device depends on where the editor lands relative to
 * the keyboard once it opens, which is not something a `react-test-renderer` tree can observe at
 * all (there is no real layout, no real keyboard, and no measured height to avoid). This is
 * noted here, not proven by a test below.
 * </p>
 */

import React, { useCallback, useState } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { clearYearCaption, setYearCaption, turnOffYearCaption } from '../../api/LifelineApi';
import {
  TIMELINE_ADD_CAPTION_TEXT,
  TIMELINE_CAPTION_CANCEL_BUTTON_TEXT,
  TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT,
  TIMELINE_CAPTION_SAVE_BUTTON_TEXT,
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
  TIMELINE_CAPTION_VISIBILITY_HINT_TEXT,
  TIMELINE_EDIT_CAPTION_TEXT,
  TIMELINE_TURN_OFF_CAPTION_TEXT,
  timelineCaptionCounterText,
} from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';

const KNOWN_SOURCES = new Set(['auto', 'own']);
const CAPTION_MAX_LENGTH = 120;

export default function YearCaption({ caption, year = null, isOwnTimeline = false, onAfterWrite }) {
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [turnOffBusy, setTurnOffBusy] = useState(false);
  const [turnOffFailed, setTurnOffFailed] = useState(false);
  // 049 T015 (FR-007): held while the caption is being edited, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(editing, 'typing');

  // The one piece of logic every viewer (owner included) shares: which source, if any, has
  // displayable text right now. `off`, an empty `auto` year, an unrecognised `source`, or
  // blank/whitespace-only text all land here as "nothing to show".
  const knownSource = caption && KNOWN_SOURCES.has(caption.source) ? caption.source : null;
  const rawText = typeof caption?.text === 'string' ? caption.text.trim() : '';
  const displayText = knownSource && rawText ? caption.text : null;
  const isAutoText = knownSource === 'auto' && !!displayText;

  const openEditor = useCallback(() => {
    setDraft(displayText || '');
    setSaveError(false);
    setEditing(true);
  }, [displayText]);

  const closeEditor = useCallback(() => {
    setEditing(false);
    setSaveError(false);
  }, []);

  const handleSave = useCallback(async () => {
    if (saving) return;
    const trimmed = draft.trim();
    setSaving(true);
    setSaveError(false);
    try {
      if (trimmed) {
        await setYearCaption(year, trimmed);
      } else {
        // FR-006: saving it empty is "clear" -- it brings the app's own line back, the same
        // write the web's own `handleSave` makes for the same reason.
        await clearYearCaption(year);
      }
      setEditing(false);
      onAfterWrite?.();
    } catch {
      // FR-027: the editor stays open and `draft` is left exactly as typed -- nothing above
      // sets `editing` back to false or touches `draft` on this path.
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }, [saving, draft, year, onAfterWrite]);

  const handleTurnOff = useCallback(async () => {
    if (turnOffBusy) return;
    setTurnOffBusy(true);
    setTurnOffFailed(false);
    try {
      await turnOffYearCaption(year);
      onAfterWrite?.();
    } catch {
      setTurnOffFailed(true);
    } finally {
      setTurnOffBusy(false);
    }
  }, [turnOffBusy, year, onAfterWrite]);

  if (editing) {
    return (
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        testID="year-caption-editor"
      >
        <TextInput
          style={styles.input}
          value={draft}
          maxLength={CAPTION_MAX_LENGTH}
          onChangeText={setDraft}
          autoFocus
          testID="year-caption-input"
        />
        <Text style={styles.hint} testID="year-caption-hint">
          {TIMELINE_CAPTION_VISIBILITY_HINT_TEXT}
        </Text>
        <View style={styles.editorControls}>
          <TouchableOpacity
            onPress={handleSave}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_CAPTION_SAVE_BUTTON_TEXT}
            accessibilityState={{ disabled: saving }}
            testID="year-caption-save"
          >
            <Text style={styles.saveText}>{TIMELINE_CAPTION_SAVE_BUTTON_TEXT}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={closeEditor}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_CAPTION_CANCEL_BUTTON_TEXT}
            accessibilityState={{ disabled: saving }}
            testID="year-caption-cancel"
          >
            <Text style={styles.cancelText}>{TIMELINE_CAPTION_CANCEL_BUTTON_TEXT}</Text>
          </TouchableOpacity>
          <Text style={styles.counter} testID="year-caption-counter">
            {timelineCaptionCounterText(draft.length)}
          </Text>
        </View>
        {saveError && (
          <Text style={styles.error} testID="year-caption-save-error">
            {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
          </Text>
        )}
      </KeyboardAvoidingView>
    );
  }

  if (!displayText) {
    // off, or an auto year with nothing to summarise: nothing for any other viewer (FR-006's
    // own floor, unchanged from T007); the owner's one way back in is "Add a caption".
    if (!isOwnTimeline) return null;
    return (
      <View style={styles.container} testID="year-caption">
        <TouchableOpacity
          onPress={openEditor}
          accessibilityRole="button"
          accessibilityLabel={TIMELINE_ADD_CAPTION_TEXT}
          testID="year-caption-add"
        >
          <Text style={styles.addText}>{TIMELINE_ADD_CAPTION_TEXT}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container} testID="year-caption">
      {isAutoText && (
        <Text style={styles.badge} testID="year-caption-badge">
          {TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT}
        </Text>
      )}
      <Text style={styles.text} testID="year-caption-text">
        {displayText}
      </Text>
      {isOwnTimeline && (
        <View style={styles.ownControls} testID="year-caption-own-controls">
          <TouchableOpacity
            onPress={openEditor}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_EDIT_CAPTION_TEXT}
            testID="year-caption-edit"
          >
            <Text style={styles.editText}>{TIMELINE_EDIT_CAPTION_TEXT}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleTurnOff}
            disabled={turnOffBusy}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_TURN_OFF_CAPTION_TEXT}
            accessibilityState={{ disabled: turnOffBusy }}
            testID="year-caption-turnoff"
          >
            <Text style={styles.turnOffText}>{TIMELINE_TURN_OFF_CAPTION_TEXT}</Text>
          </TouchableOpacity>
        </View>
      )}
      {turnOffFailed && (
        <Text style={styles.error} testID="year-caption-turnoff-error">
          {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    marginTop: 6,
    paddingHorizontal: 4,
  },
  badge: {
    color: p.timelineMuted,
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  text: {
    color: p.timelineCaption,
    fontSize: 14,
  },
  addText: {
    color: p.primaryText,
    fontSize: 13,
    fontWeight: '700',
  },
  ownControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 4,
  },
  editText: {
    color: p.primaryText,
    fontSize: 12,
    fontWeight: '700',
  },
  turnOffText: {
    color: p.timelineMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  error: {
    color: p.timelineDanger,
    fontSize: 12,
    marginTop: 4,
  },
  input: {
    color: p.timelineText,
    fontSize: 14,
    borderBottomWidth: 1,
    borderBottomColor: p.timelineCaptionLine,
    paddingVertical: 4,
  },
  hint: {
    color: p.timelineMuted,
    fontSize: 11,
    marginTop: 4,
  },
  editorControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 6,
  },
  saveText: {
    color: p.primaryText,
    fontSize: 13,
    fontWeight: '700',
  },
  cancelText: {
    color: p.timelineMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  counter: {
    color: p.timelineMuted,
    fontSize: 11,
    marginLeft: 'auto',
  },
}));
