/**
 * 033 T009: `MomentRow` -- one memory highlight, as a row in the year page's Highlights list
 * (FR-011): a thumbnail, its own words, and the reason chip beside its date.
 *
 * <p>
 * <b>Display only.</b> This task's brief is explicit that star/Hide/"Not for me" (FR-012,
 * FR-014) are Tasks 17/18's, and the expand-to-read-memory control (FR-018) is Tasks 13/14's --
 * this row renders none of them yet. A later task is free to add them as siblings of what is
 * here, the same way the web's own `MomentRow.jsx` carries them as a sibling `<span
 * className="tl-moment-controls">`, never nested inside the pressable row.
 * </p>
 *
 * <p>
 * <b>033 T012: `onPress`/`focused`, both optional, are the row-tap wiring (FR-008).</b> Given an
 * `onPress`, the whole row becomes a `TouchableOpacity` (`HighlightList.js` supplies it, wired to
 * focus the year page's photo area on this memory's own moment); omitted, the row stays a plain
 * `View`, the same "nothing listening -&gt; nothing tappable" rule `onShowAll` already follows
 * one file up. `focused`, given true, marks the row as the one the photo area currently shows --
 * FR-008's own "marks the row" -- independently of whether `onPress` is given, so a focused row
 * reads as focused even if a later caller renders it without a handler.
 * </p>
 *
 * <p>
 * <b>033 T014: the expand control (FR-018), always rendered, for any viewer.</b> Unlike `onPress`
 * above, this is never conditional on a caller wiring it -- FR-018 is a MUST for "every memory
 * row", not an opt-in affordance like the row-tap, so the control always renders and simply calls
 * `onToggleExpand?.(moment.entryId)` if nothing is listening (the same no-op-when-unwired shape,
 * just never the reason the control itself is absent). It is a sibling of the pressable row, not
 * nested inside it -- this file's own header already drew that boundary for star/Hide/"Not for
 * me" (Tasks 17/18), and the expand control follows the same rule. `expanded`, given true, mounts
 * `MemoryPanel` (T013) directly under the row with this row's own `moment.entryId`, and swaps the
 * control's own label/accessibilityLabel from {@link TIMELINE_EXPAND_MEMORY_TEXT} to
 * {@link TIMELINE_COLLAPSE_MEMORY_TEXT} -- which of the two is open, and that only one memory is
 * ever open at once, is `TimelineScreen.js`'s own job (`openEntryId`), not this row's: this
 * component only ever renders what it is told. `currentUserId`/`onOpenInJournal` are forwarded to
 * `MemoryPanel` unchanged, for its own FR-021 "Open in Journal" (left unwired by the container
 * until T016; a tap is then simply a no-op, not a crash). `onRowLayout(entryId, y)`, given, is
 * this row's own `onLayout` relative to its immediate parent -- `TimelineScreen.js`'s best-effort
 * way of scrolling the row that was just expanded into view (see that file's own header for the
 * judgment call this involves).
 * </p>
 *
 * <h3>033 T017: star, Hide/"Show in highlights", and the "hidden from highlights" badge
 * (FR-012, FR-027)</h3>
 * <p>
 * <b>Judgment call: "one's own memories" is per-memory authorship, not "this is my own
 * Timeline".</b> The task brief for this change frames FR-012/FR-013 as both being about whose
 * Timeline is open, but reading the web's own, released `MomentRow.jsx` (`029`, `git show
 * origin/main:src/pages/Timeline/components/MomentRow.jsx`, never edited) settles it the other
 * way for a memory row: `showOwnControls = Boolean(moment.isCurrentUser)`, and its own test
 * renders that row with `personId="dad"` (a relative's Timeline) and still expects the controls,
 * because the memory itself was authored by the viewer (`LifelineService.cs`'s
 * `IsCurrentUser: entry.UserId == userId` -- a fact about who wrote the entry, not about which
 * Timeline it is showing on). This is also the exact rule FR-021's "Open in Journal" already
 * uses one row down (`MemoryPanel.js`'s own `isOwnMemory(entry, currentUserId)`), so this row
 * reuses that same helper rather than inventing a second "is this mine" test. The practical
 * upshot: a relative's Timeline can still show star/Hide on a row the viewer themselves wrote
 * (e.g. an entry about a shared trip the viewer journalled and their parent's Timeline also
 * carries) -- that is not a bug, it is the one case this distinction exists for. `TripRow.js`'s
 * own Hide is the other half of the same distinction, and is gated on whose Timeline is open
 * instead, because a trip has several members and no single author to ask.
 * </p>
 * <p>
 * <b>Failure handling (FR-027):</b> a star or Hide/Show write optimistically updates the row
 * (`markOverride`) so it reads as changed the instant it is tapped, then calls
 * {@link import('../../api/LifelineApi').setTimelineMark}/
 * {@link import('../../api/LifelineApi').clearTimelineMark}. On success the override is cleared
 * (the row defers back to `moment.mark`, which a caller's own refetch -- `onAfterWrite`, below --
 * is expected to bring current) and `onAfterWrite?.()` runs. On failure the override reverts to
 * whatever the row showed before the tap, {@link TIMELINE_CAPTION_SAVE_ERROR_TEXT} ("Couldn't
 * save. Try again") appears under the row, and nothing is left half-changed.
 * </p>
 * <p>
 * <b>`onAfterWrite`, optional:</b> called with no arguments once a star/Hide/Show write
 * succeeds. This row has no `personId`/`year` of its own to call
 * `useTimelineData.js`'s own `dropAndRefetchYear` with (unlike the web's `MomentRow.jsx`, which
 * imports `refreshYear` directly) -- the caller that does have them is expected to close over
 * `dropAndRefetchYear` and pass it here. Left unwired, this is simply a no-op, the same
 * "nothing listening -&gt; nothing happens" rule every other optional callback on this row
 * already follows; the row's own optimistic update still shows the change immediately either
 * way, so leaving it unwired is a (documented) staleness risk on navigating away and back, never
 * a correctness one -- the write itself has already reached the server.
 * </p>
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import DerivativeImage from '../media/DerivativeImage';
import MemoryPanel from './MemoryPanel';
import { isOwnMemory } from '../journal/JournalEntryCard';
import { setTimelineMark, clearTimelineMark } from '../../api/LifelineApi';
import { formatMomentDate, galleryItemsFromMoments } from './timelineModel';
import {
  TIMELINE_REASON_CHIP_LABELS,
  timelineGatheringReasonText,
  TIMELINE_EXPAND_MEMORY_TEXT,
  TIMELINE_COLLAPSE_MEMORY_TEXT,
  TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT,
  TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT,
  TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT,
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
} from './timelineWording';

const THUMB_SIZE = 48;

/**
 * A highlight's own `reason` -> the chip text naming why it was picked -- a fact about the
 * pick, never what the day meant (Principle I). Ported in semantics from the web's own
 * `MomentRow.jsx` `reasonChipText` (029 T014, read with `git show origin/main:...`, never
 * edited): `reason.kind` is the server's own vocabulary, shared with the web (FR-025), so this
 * switch must keep the same shape as that one.
 *
 * <p>
 * <b>Exported deliberately</b> (as the web's own does): Tasks 17/18 need to recognise the exact
 * same `reason.kind` values to decide dismiss-eligibility (a gathering or a "Trip"-reason
 * memory gets "Not for me"; FR-014) -- the switch below is where that vocabulary lives, so a
 * later task reads it here rather than guessing at the strings again.
 * </p>
 *
 * @param {{kind?: string, peopleCount?: number}|null} reason
 * @returns {string} empty for a reason with no chip of its own ('none', or no reason at all).
 */
export function reasonChipText(reason) {
  if (!reason) return '';
  switch (reason.kind) {
    case 'starred': return TIMELINE_REASON_CHIP_LABELS.starred;
    case 'story': return TIMELINE_REASON_CHIP_LABELS.yourStory;
    case 'first_visit': return TIMELINE_REASON_CHIP_LABELS.firstVisit;
    case 'trip': return TIMELINE_REASON_CHIP_LABELS.trip;
    case 'life_event': return TIMELINE_REASON_CHIP_LABELS.lifeEvent;
    case 'gathering': return timelineGatheringReasonText(reason.peopleCount);
    default: return '';
  }
}

/** The memory's own words -- its title, its text, or a filler for neither (mirrors the web's
 * own `textOf`). */
export function momentText(moment) {
  return moment?.title || moment?.text || 'Untitled memory';
}

export default function MomentRow({
  moment,
  reason = null,
  focused = false,
  onPress,
  expanded = false,
  onToggleExpand,
  currentUserId = null,
  onOpenInJournal,
  onRowLayout,
  onAfterWrite,
}) {
  const safeMoment = moment || {};
  const entryId = safeMoment.entryId;
  const thumb = galleryItemsFromMoments([safeMoment])[0] || null;
  const chipText = reasonChipText(reason);
  const when = formatMomentDate(safeMoment.date, safeMoment.datePrecision);

  // 033 T017 (FR-012): one's own memory -- authorship, not "my own Timeline". See this file's
  // own header for why this is the same test FR-021's "Open in Journal" already uses, and why
  // that is the web's own, verified behaviour rather than a guess.
  const showOwnControls = isOwnMemory(safeMoment, currentUserId);
  const [markOverride, setMarkOverride] = useState(undefined); // undefined = defer to moment.mark
  const [markBusy, setMarkBusy] = useState(false);
  const [markFailed, setMarkFailed] = useState(false);
  const effectiveMark = markOverride !== undefined ? markOverride : (safeMoment.mark || null);

  const handleLayout = useCallback(
    (event) => {
      if (!onRowLayout || !entryId) return;
      onRowLayout(entryId, event.nativeEvent.layout.y);
    },
    [onRowLayout, entryId],
  );

  const handleToggleExpand = useCallback(() => {
    onToggleExpand?.(entryId);
  }, [onToggleExpand, entryId]);

  // 033 T017 (FR-012, FR-027): star / Hide / Show in highlights, the viewer's own memory only.
  // Optimistic (`markOverride`), reverted to whatever the row showed before the tap on failure,
  // with "Couldn't save. Try again" said on the row -- never left half-changed.
  const applyMark = useCallback(
    async (nextMark) => {
      if (markBusy) return;
      const previous = effectiveMark;
      setMarkBusy(true);
      setMarkFailed(false);
      setMarkOverride(nextMark);
      try {
        if (nextMark) await setTimelineMark(entryId, nextMark);
        else await clearTimelineMark(entryId);
        setMarkOverride(undefined);
        onAfterWrite?.();
      } catch {
        setMarkOverride(previous);
        setMarkFailed(true);
      } finally {
        setMarkBusy(false);
      }
    },
    [markBusy, effectiveMark, entryId, onAfterWrite],
  );

  const content = (
    <>
      <View style={styles.thumbWrap}>
        {thumb ? (
          <DerivativeImage media={thumb} variant="grid" style={styles.thumb} />
        ) : (
          <View style={[styles.thumb, styles.thumbPlaceholder]} />
        )}
      </View>

      <View style={styles.body}>
        <Text style={styles.text} numberOfLines={2}>{momentText(safeMoment)}</Text>
        <View style={styles.meta}>
          {!!chipText && (
            <View style={styles.chip}>
              <Text style={styles.chipText}>{chipText}</Text>
            </View>
          )}
          {/* FR-012/FR-016: the owner's own badge on a memory they have hidden. Reachable from
              the highlights list only in theory -- a hidden memory is never one of the server's
              own picks -- so in practice this only ever shows in Show all, the same way the web's
              own MomentRow.jsx documents it. */}
          {showOwnControls && effectiveMark === 'hidden' && (
            <Text style={styles.hiddenBadge} testID="moment-row-hidden-badge">
              {TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT}
            </Text>
          )}
          {!!when && <Text style={styles.when}>{when}</Text>}
        </View>
      </View>
    </>
  );

  const row = onPress ? (
    <TouchableOpacity
      style={[styles.row, focused && styles.rowFocused]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: focused }}
      testID="moment-row"
    >
      {content}
    </TouchableOpacity>
  ) : (
    <View style={[styles.row, focused && styles.rowFocused]} testID="moment-row">
      {content}
    </View>
  );

  // 033 T014 (FR-018): the expand control, and the panel it opens, are siblings of the row
  // above -- never nested inside the pressable, the same boundary this file's own header draws
  // for star/Hide/"Not for me" (Tasks 17/18). Always rendered, for any viewer: FR-018 is a MUST
  // for "every memory row", not an opt-in affordance.
  //
  // 033 T017 (FR-012): star/Hide/Show, the viewer's own memory only, sit in the same controls
  // row, to its left -- a sibling of the pressable row and of the expand control, never nested
  // inside either.
  return (
    <View onLayout={handleLayout} testID="moment-row-wrapper">
      {row}

      <View style={[styles.controlsRow, showOwnControls && styles.controlsRowWithOwn]}>
        {showOwnControls && (
          <View style={styles.ownControls} testID="moment-row-own-controls">
            <TouchableOpacity
              onPress={() => applyMark(effectiveMark === 'starred' ? null : 'starred')}
              accessibilityRole="button"
              accessibilityLabel="Star"
              accessibilityState={{ selected: effectiveMark === 'starred', disabled: markBusy }}
              disabled={markBusy}
              style={styles.starButton}
              testID="moment-row-star"
            >
              <Text style={styles.starText}>{effectiveMark === 'starred' ? '★' : '☆'}</Text>
            </TouchableOpacity>

            {effectiveMark === 'hidden' ? (
              <TouchableOpacity
                onPress={() => applyMark(null)}
                accessibilityRole="button"
                accessibilityLabel={TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT}
                accessibilityState={{ disabled: markBusy }}
                disabled={markBusy}
                style={styles.hideButton}
                testID="moment-row-show"
              >
                <Text style={styles.hideText}>{TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => applyMark('hidden')}
                accessibilityRole="button"
                accessibilityLabel={TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT}
                accessibilityState={{ disabled: markBusy }}
                disabled={markBusy}
                style={styles.hideButton}
                testID="moment-row-hide"
              >
                <Text style={styles.hideText}>{TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <TouchableOpacity
          onPress={handleToggleExpand}
          accessibilityRole="button"
          accessibilityLabel={expanded ? TIMELINE_COLLAPSE_MEMORY_TEXT : TIMELINE_EXPAND_MEMORY_TEXT}
          accessibilityState={{ expanded }}
          style={styles.expandButton}
          testID="moment-row-expand"
        >
          <Text style={styles.expandText}>
            {expanded ? TIMELINE_COLLAPSE_MEMORY_TEXT : TIMELINE_EXPAND_MEMORY_TEXT}
          </Text>
        </TouchableOpacity>
      </View>

      {/* FR-027: said on the row, not swallowed -- and the row above has already reverted
          (`markOverride` put back to what it was) by the time this renders. */}
      {markFailed && (
        <Text style={styles.markError} testID="moment-row-mark-error">
          {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
        </Text>
      )}

      {expanded && (
        <MemoryPanel
          entryId={entryId}
          currentUserId={currentUserId}
          onOpenInJournal={onOpenInJournal}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  rowFocused: {
    backgroundColor: 'rgba(67, 97, 238, 0.14)',
    borderRadius: 10,
  },
  thumbWrap: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 8,
  },
  thumbPlaceholder: {
    backgroundColor: '#1b2638',
  },
  body: {
    flex: 1,
  },
  text: {
    color: '#E8EEF7',
    fontSize: 14,
    fontWeight: '500',
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: 'rgba(67, 97, 238, 0.18)',
  },
  chipText: {
    color: '#9fb4e8',
    fontSize: 11,
    fontWeight: '600',
  },
  when: {
    color: '#8AA0BC',
    fontSize: 12,
  },
  hiddenBadge: {
    color: '#8AA0BC',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 6,
  },
  controlsRowWithOwn: {
    justifyContent: 'space-between',
  },
  ownControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  starButton: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  starText: {
    color: '#f5c542',
    fontSize: 16,
  },
  hideButton: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  hideText: {
    color: '#8AA0BC',
    fontSize: 12,
    fontWeight: '600',
  },
  markError: {
    color: '#e05656',
    fontSize: 12,
    marginTop: -2,
    marginBottom: 6,
  },
  expandButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  expandText: {
    color: '#4361ee',
    fontSize: 12,
    fontWeight: '700',
  },
});
