/**
 * 033 T013: `MemoryPanel` -- the body FR-018's expand control opens under a Timeline row: a
 * memory's date at its own stored precision, its place, its full text, and its voice notes,
 * playable with the app's own `AudioPlayer`.
 *
 * <p>
 * <b>Self-contained, not wired into anything yet.</b> FR-018's expand control, and the
 * single-open-at-a-time rule it carries, are Task 14's job -- not yet built as of this task. A
 * screen only has to mount this under a row once it already knows which `entryId` is expanded;
 * this component owns nothing about *when* it is shown, only what it shows once it is.
 * </p>
 *
 * <h3>Fetch and failure (FR-020)</h3>
 * <p>
 * Fetched with `JournalApi.getEntry` + `adaptEntry` (`SocialService.js`) -- the same sharing
 * check every other read of one entry in this app already goes through, not a parallel one
 * invented for Timeline. `ApiClient` throws an `ApiError` whose `.status` carries the HTTP
 * status; `LifelineApi.js`'s own `readOrNullOn404` (T004) is this repo's established reading of
 * that field. Here the two failures are told apart rather than folded together, because they
 * have different ways back: a 404 means the memory is gone or no longer shared with this viewer
 * and reads as {@link TIMELINE_MEMORY_UNAVAILABLE_TEXT} with no retry at all (there is nothing a
 * second attempt could fix); any other failure might not recur, and reads as
 * {@link TIMELINE_MEMORY_LOAD_ERROR_TEXT} with {@link TIMELINE_RETRY_BUTTON_TEXT}.
 * </p>
 *
 * <h3>Ownership (FR-021)</h3>
 * <p>
 * `isOwnMemory` (`JournalEntryCard.js`) is this repo's one place that decides whose memory a
 * card belongs to, shared rather than re-derived here -- `JournalScreen.js` calls it with
 * `authUser?.id` from its own auth context, and this panel takes the same `currentUserId` as a
 * plain prop so it applies the identical rule without importing auth machinery of its own (the
 * caller, which already has the signed-in user, is better placed to supply it than a panel
 * mounted deep under a Timeline row). "Open in Journal" renders only when it is true.
 * </p>
 *
 * <h3>Judgment call: date, place, text and voice notes only -- no photos/videos</h3>
 * <p>
 * FR-018's own list is "date at its precision, place, full text and playable voice notes", and
 * the prototype (`phone-memory.png`) shows exactly that under the row -- the row above the panel,
 * and the year page's own photo area, already carry the memory's pictures. This file does not
 * render `photos`/`video` content blocks at all; that is deliberate, not an oversight.
 * </p>
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { JournalApi } from '../../api/JournalApi';
import { adaptEntry } from '../../services/SocialService';
import { isOwnMemory } from '../journal/JournalEntryCard';
import { FreshAudioPlayer } from '../media/FreshAudioPlayer';
import AddedLaterMark from '../journal/AddedLaterMark';
import { pieceIsAddedLater } from '../../utils/addedLater';
import { formatMomentDate } from './timelineModel';
import {
  TIMELINE_OPEN_IN_JOURNAL_TEXT,
  TIMELINE_MEMORY_UNAVAILABLE_TEXT,
  TIMELINE_MEMORY_LOAD_ERROR_TEXT,
  TIMELINE_RETRY_BUTTON_TEXT,
} from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';



/** Named after the prototype's own state names (see this file's header and the task brief),
 * so a test or a reviewer can go straight from a screenshot to the branch that renders it. */
export const MemoryPanelStatus = Object.freeze({
  LOADING: 'loading',
  READY: 'memory',
  ERROR: 'memory-error',
  GONE: 'memory-gone',
});

/**
 * A memory's text blocks, in block order -- mirrors `JournalEntryDetail.js`'s own
 * `textBlocks = entry.contentBlocks?.filter(b => b.type === 'text')`, read by regex rather than
 * recomputed differently here.
 */
function textBlocksOf(entry) {
  return (entry?.contentBlocks || []).filter((block) => block.type === 'text' && block.content);
}

/**
 * A memory's voice notes, one `AudioPlayer` each -- mirrors `JournalEntryDetail.js`'s own
 * `audioItems`: an audio block's media items, each carrying the block's own waveform when it has
 * none of its own (`adaptBlock`, `SocialService.js`, never sets one per item for a server-fetched
 * entry, so this in practice always falls through to the block's).
 */
function audioItemsOf(entry) {
  // `entry` is also the memory whose day an unsynced piece is judged against.
  return (entry?.contentBlocks || [])
    .filter((block) => block.type === 'audio')
    .flatMap((block) =>
      (block.media || []).map((media) => ({
        ...media,
        waveform: media.waveform ?? block.waveform,
        addedLater: pieceIsAddedLater(block, entry),
      }))
    );
}

/**
 * @param {string} entryId - the memory to fetch and show.
 * @param {string|null} [currentUserId] - the viewer's own id, exactly as `JournalScreen.js`
 *   passes `authUser?.id` to `JournalEntryCard`. Falsy means "Open in Journal" never shows,
 *   matching `isOwnMemory`'s own rule that a falsy id cannot own anything.
 * @param {(entryId: string) => void} [onOpenInJournal] - called with this memory's id when the
 *   viewer taps "Open in Journal". Navigation is the caller's job, not this component's --
 *   mirrors `YearList`'s own `onSelectYear` boundary.
 */
export default function MemoryPanel({ entryId, currentUserId = null, onOpenInJournal }) {
  const styles = useStyles();
  const { palette } = useLook();
  const [status, setStatus] = useState(MemoryPanelStatus.LOADING);
  const [entry, setEntry] = useState(null);

  /**
   * One epoch for every call that can read this memory, whichever path started it -- the
   * `useEffect` below (first mount, or `entryId` changing) and the "Try again" button's
   * `onPress={load}` alike. A closure-local `cancelled` flag (this file's previous approach)
   * only ever got wired to its cleanup through the effect; a retry invoked directly from
   * `onPress` returned a cleanup nothing called, so a response landing after the retry's own
   * caller had moved on -- the panel unmounted, or re-pointed at a different `entryId` -- was
   * never dropped. An epoch has no such gap: every call, effect-driven or manual, bumps the same
   * ref before it starts and is compared against it when it resolves, so only the most recent
   * call of either kind is ever allowed to touch state.
   */
  const epochRef = useRef(0);

  const load = useCallback(() => {
    epochRef.current += 1;
    const myEpoch = epochRef.current;
    setStatus(MemoryPanelStatus.LOADING);
    setEntry(null);

    if (!entryId) {
      setStatus(MemoryPanelStatus.GONE);
      return;
    }

    JournalApi.getEntry(entryId)
      .then((raw) => {
        if (myEpoch !== epochRef.current) return; // superseded -- a newer call, or unmount, won
        setEntry(adaptEntry(raw || {}));
        setStatus(MemoryPanelStatus.READY);
      })
      .catch((error) => {
        if (myEpoch !== epochRef.current) return;
        setStatus(error?.status === 404 ? MemoryPanelStatus.GONE : MemoryPanelStatus.ERROR);
      });
  }, [entryId]);

  // `load` already captures `entryId`, so this effect's own dependency on `load` is how it
  // re-fetches when `entryId` changes. The cleanup bumps the shared epoch on every run -- on
  // unmount, and just before the next effect run when `entryId` changes -- which is what catches
  // a manually-triggered retry still in flight at either moment: it shares `epochRef` with this
  // effect, so bumping it here drops the retry's own response too, not just this effect's.
  useEffect(() => {
    load();
    return () => {
      epochRef.current += 1;
    };
  }, [load]);

  if (status === MemoryPanelStatus.LOADING) {
    return (
      <View style={styles.panel} testID="memory-panel-loading">
        <ActivityIndicator size="small" color={palette.primaryText} />
      </View>
    );
  }

  if (status === MemoryPanelStatus.GONE) {
    return (
      <View style={styles.panel} testID="memory-panel-memory-gone">
        <Text style={styles.message}>{TIMELINE_MEMORY_UNAVAILABLE_TEXT}</Text>
      </View>
    );
  }

  if (status === MemoryPanelStatus.ERROR) {
    return (
      <View style={styles.panel} testID="memory-panel-memory-error">
        <Text style={styles.message}>{TIMELINE_MEMORY_LOAD_ERROR_TEXT}</Text>
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={load}
          accessibilityRole="button"
          accessibilityLabel={TIMELINE_RETRY_BUTTON_TEXT}
        >
          <Text style={styles.retryText}>{TIMELINE_RETRY_BUTTON_TEXT}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const when = formatMomentDate(entry?.date, entry?.datePrecision);
  const place = entry?.location?.name || '';
  const metaLine = [place, when].filter(Boolean).join(' · ');
  const textBlocks = textBlocksOf(entry);
  const audioItems = audioItemsOf(entry);
  const showOpenInJournal = isOwnMemory(entry, currentUserId);

  return (
    <View style={styles.panel} testID="memory-panel-memory">
      {!!metaLine && <Text style={styles.meta}>{metaLine}</Text>}

      {textBlocks.map((block, index) => (
        <View key={block.id || index}>
          <Text style={styles.text}>{block.content}</Text>
          {pieceIsAddedLater(block, entry) && <AddedLaterMark color={palette.timelineMuted} />}
        </View>
      ))}

      {/* No `duration` prop: `JournalEntryDetail.js`'s own voice-note rendering passes none
          either, and lets `AudioPlayer` read it from the player's own playback status once
          loaded -- a block's `duration` (set on write, `journalBlocks.js`) is not reliably
          carried onto a server-adapted media item (`adaptBlock`, `SocialService.js`), so passing
          it here would risk showing a wrong duration rather than none at all. */}
      {audioItems.map((audio, index) => (
        <React.Fragment key={audio.id || index}>
          <FreshAudioPlayer
            audio={audio}
            isOwn={showOpenInJournal}
            waveformData={audio.waveform}
            primaryColor={palette.primary}
            compact
            style={styles.audioPlayer}
          />
          {audio.addedLater && <AddedLaterMark color={palette.timelineMuted} />}
        </React.Fragment>
      ))}

      {showOpenInJournal && (
        <TouchableOpacity
          style={styles.openButton}
          onPress={() => onOpenInJournal?.(entryId)}
          accessibilityRole="button"
          accessibilityLabel={TIMELINE_OPEN_IN_JOURNAL_TEXT}
        >
          <Text style={styles.openButtonText}>{TIMELINE_OPEN_IN_JOURNAL_TEXT}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}



const useStyles = makeStyles((p) => ({
  panel: {
    marginTop: 8,
    marginBottom: 4,
    padding: 14,
    borderRadius: 12,
    backgroundColor: p.timelineMemoryPanel,
    gap: 10,
  },
  meta: {
    color: p.timelineMuted,
    fontSize: 12,
  },
  text: {
    color: p.timelineText,
    fontSize: 14,
    lineHeight: 20,
  },
  audioPlayer: {
    marginTop: 2,
  },
  openButton: {
    marginTop: 4,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: p.primary,
  },
  openButtonText: {
    color: p.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  message: {
    color: p.timelineMuted,
    fontSize: 13,
    textAlign: 'center',
  },
  retryBtn: {
    alignSelf: 'center',
    marginTop: 4,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: p.primary,
  },
  retryText: {
    color: p.onPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
}));
