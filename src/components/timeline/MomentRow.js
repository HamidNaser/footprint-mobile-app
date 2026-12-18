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
 *
 * <h3>033 T018: "Not for me" / Undo, any OTHER viewer, on a gathering or a "Trip"-reason
 * memory (FR-014, `029` FR-027)</h3>
 * <p>
 * <b>`isOwnTimeline`, a plain boolean prop (default `false`, the same "omitted means a
 * relative's Timeline" convention `TripRow.js`'s own prop already pins), tells this row whose
 * Timeline is open</b> -- a different question from `showOwnControls` above, which is about who
 * <i>wrote</i> the memory. `dismissEligible = !isOwnTimeline && reason && (reason.kind ===
 * 'gathering' || reason.kind === 'trip') && Boolean(reason.dismissKey)`, read from the web's own,
 * released `MomentRow.jsx` (`029`, `git show origin/main:src/pages/Timeline/components/
 * MomentRow.jsx`, never edited) rather than guessed at -- exactly the vocabulary `reasonChipText`
 * above already reads the same `reason.kind` field for. The two booleans are independent and may
 * both be true at once: a memory the viewer themselves wrote can still be a gathering guess on a
 * relative's Timeline, and then carries both star/Hide (its own authorship) and "Not for me" (the
 * Timeline it is being viewed on) side by side.
 * </p>
 * <p>
 * <b>The placeholder, and why it replaces the whole row.</b> `029` FR-027 (elaborated in that
 * feature's own `tasks.md` T017, quoted in `spec.md`'s "Changes during build") settled on a
 * two-layer behaviour: "the row itself holds the placeholder while the dismissed item is still in
 * the re-fetched list; the page appends it after the highlights once the item has dropped out of
 * the list entirely". This row is the first layer -- while `reason?.dismissKey` on this render
 * still equals the one just dismissed (`dismissedKeyRef`), the whole row collapses to "Not for me"
 * with Undo in its place (`showPlaceholder`), ported verbatim from the web's own row (never a
 * bare label beside the normal content, which is not what "in its place" was built to mean
 * there). If a refetch keeps the memory but under a *different* reason (losing a gathering pick
 * while a "starred" pick still holds it, FR-027's own "stays among their highlights only if
 * another reason still picks it"), the row un-collapses and Undo moves back beside the other
 * controls (`showInlineUndo`) -- `HighlightList.js` is the second layer, for the case this row
 * cannot cover at all: the item leaving `highlights` outright, which unmounts this component and
 * every piece of state it holds.
 * </p>
 * <p>
 * `onDismissed(dismissKey, entryId)`/`onRestored(dismissKey)`, both optional, are how this row
 * tells `HighlightList.js` a dismiss/Undo actually landed, so that second layer's own tracking
 * (which survives this row vanishing entirely on a refetch) stays in step with this row's own,
 * local, optimistic placeholder -- the exact contract the web's own `onDismissed`/`onRestored`
 * document on `MomentRow.jsx`. `personId`, forwarded unchanged, is "the Timeline's own personId"
 * `contracts/lifeline-trips-and-dismissal.md` (029) requires in the dismiss call's own body --
 * never the viewer's own id, which `currentUserId` already carries for a different purpose.
 * </p>
 */

import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import DerivativeImage from '../media/DerivativeImage';
import MemoryPanel from './MemoryPanel';
import { isOwnMemory } from '../journal/JournalEntryCard';
import { setTimelineMark, clearTimelineMark, dismissCandidate, restoreCandidate } from '../../api/LifelineApi';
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
  TIMELINE_NOT_FOR_ME_TEXT,
  TIMELINE_UNDO_TEXT,
} from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';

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
  // 036 T030 (FR-013, SC-001): whose row this is, drawn on the meta line after the reason chip
  // and before the date -- "You · 8 Jan", "Sami · 13 Jan" -- for a list that mixes several
  // people's rows. Same year passes it; a person's own year page passes nothing and the row is
  // exactly what it was (FR-031, SC-007), since there every row is that one person's.
  ownerName = '',
  // 036 T030 fix round 1 (FR-013, SC-001): where this memory was, last on the meta line, after
  // the date -- "You · 8 Jan · Amman", the approved states' own order (`phone.html`'s `row()`:
  // chip, name, date, then the place). Same as `ownerName` above in every other respect: Same
  // year passes it, a person's own year page passes nothing and the row is exactly what it was
  // (FR-031, SC-007), and a memory with no resolved place simply has nothing drawn here.
  placeName = '',
  focused = false,
  onPress,
  expanded = false,
  onToggleExpand,
  currentUserId = null,
  onOpenInJournal,
  onRowLayout,
  onAfterWrite,
  // 033 T018 (FR-014): whose Timeline this is -- see this file's own header for why this is a
  // different question from `showOwnControls` above, and why "omitted" means "a relative's
  // Timeline", the same convention `TripRow.js`'s own prop already pins.
  isOwnTimeline = false,
  // 033 T018: "the Timeline's own personId" the dismiss call needs (contracts/
  // lifeline-trips-and-dismissal.md, 029) -- never the viewer's own id.
  personId = null,
  // 033 T018: told once a dismiss/Undo actually lands, so `HighlightList.js`'s own tracking
  // (which survives this row vanishing entirely on a refetch) stays in step. See this file's
  // own header.
  onDismissed = null,
  onRestored = null,
}) {
  const styles = useStyles();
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

  // 033 T018 (FR-014): "Not for me" / Undo, any OTHER viewer -- a gathering or a "Trip"-reason
  // memory only. Ported from the web's own `MomentRow.jsx` `dismissEligible`, read with `git
  // show origin/main:...`, never edited: the exact same `reason.kind` check `reasonChipText`
  // above already reads, plus `isOwnTimeline` (see this file's own header for why that is a
  // separate question from `showOwnControls`).
  const dismissEligible = !isOwnTimeline && !!reason
    && (reason.kind === 'gathering' || reason.kind === 'trip') && !!reason.dismissKey;
  const [isDismissed, setIsDismissed] = useState(false);
  const [dismissBusy, setDismissBusy] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const [dismissFailed, setDismissFailed] = useState(false);
  // The dismissKey this row actually dismissed, kept after a tap even once a refetch changes
  // (or clears) `reason` out from under it -- see `sameReasonAsDismissed` below.
  const dismissedKeyRef = useRef(null);

  const handleDismiss = useCallback(async () => {
    if (dismissBusy || !reason?.dismissKey) return;
    const dismissKey = reason.dismissKey;
    setDismissBusy(true);
    setDismissFailed(false);
    dismissedKeyRef.current = dismissKey;
    try {
      await dismissCandidate(dismissKey, personId);
      setIsDismissed(true);
      // The moment's own entryId -- `HighlightList.js`'s own way to tell "still in the
      // re-fetched list, under another reason" apart from "gone entirely" (FR-027).
      onDismissed?.(dismissKey, entryId ?? null);
      onAfterWrite?.();
    } catch {
      setDismissFailed(true);
    } finally {
      setDismissBusy(false);
    }
  }, [dismissBusy, reason, personId, entryId, onDismissed, onAfterWrite]);

  const handleUndo = useCallback(async () => {
    if (undoBusy) return;
    const restoredKey = dismissedKeyRef.current;
    if (!restoredKey) return;
    setUndoBusy(true);
    setDismissFailed(false);
    try {
      await restoreCandidate(restoredKey);
      setIsDismissed(false);
      dismissedKeyRef.current = null;
      onRestored?.(restoredKey);
      onAfterWrite?.();
    } catch {
      setDismissFailed(true);
    } finally {
      setUndoBusy(false);
    }
  }, [undoBusy, onRestored, onAfterWrite]);

  // 029 FR-027 (elaborated in that feature's own tasks.md T017; see this file's own header):
  // the row holds its own placeholder only while the freshly re-fetched `reason` still names the
  // exact pick just dismissed. Once a refetch either drops the reason or replaces it with a
  // different one, the row un-collapses and Undo moves beside whatever controls remain -- the
  // "stays among their highlights only if another reason still picks it" half of FR-027.
  const sameReasonAsDismissed = isDismissed && reason?.dismissKey === dismissedKeyRef.current;
  const showPlaceholder = sameReasonAsDismissed;
  const showInlineUndo = isDismissed && !sameReasonAsDismissed;

  if (showPlaceholder) {
    return (
      <View testID="moment-row-dismissed-placeholder">
        <View style={styles.dismissedRow} testID="moment-row-dismissed">
          <Text style={styles.dismissedText}>{TIMELINE_NOT_FOR_ME_TEXT}</Text>
          <TouchableOpacity
            onPress={handleUndo}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_UNDO_TEXT}
            accessibilityState={{ disabled: undoBusy }}
            disabled={undoBusy}
            testID="moment-row-undo"
          >
            <Text style={styles.undoText}>{TIMELINE_UNDO_TEXT}</Text>
          </TouchableOpacity>
        </View>
        {dismissFailed && (
          <Text style={styles.markError} testID="moment-row-dismiss-error">
            {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
          </Text>
        )}
      </View>
    );
  }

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
          {!!ownerName && (
            <Text style={styles.owner} numberOfLines={1} testID="moment-row-owner">
              {ownerName}
            </Text>
          )}
          {!!when && <Text style={styles.when}>{when}</Text>}
          {!!placeName && (
            <Text style={styles.place} numberOfLines={1} testID="moment-row-place">
              {placeName}
            </Text>
          )}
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
  //
  // 033 T018 (FR-014): "Not for me"/Undo join the same left-hand group -- on the row, never
  // behind a menu, and independent of star/Hide (see this file's own header: both may show at
  // once).
  const hasLeftControls = showOwnControls || (dismissEligible && !isDismissed) || showInlineUndo;

  return (
    <View onLayout={handleLayout} testID="moment-row-wrapper">
      {row}

      <View style={[styles.controlsRow, hasLeftControls && styles.controlsRowWithOwn]}>
        {hasLeftControls && (
          <View style={styles.ownControls} testID="moment-row-left-controls">
            {showOwnControls && (
              <>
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
              </>
            )}

            {/* 033 T018 (FR-014): any OTHER viewer, a gathering or a "Trip"-reason memory --
                on the row, never behind a menu. Hidden the instant a dismiss succeeds
                (`isDismissed`); `showPlaceholder` above has already returned before this point
                for the common case, this guard only matters for `showInlineUndo`'s "picked
                under another reason" case. */}
            {dismissEligible && !isDismissed && (
              <TouchableOpacity
                onPress={handleDismiss}
                accessibilityRole="button"
                accessibilityLabel={TIMELINE_NOT_FOR_ME_TEXT}
                accessibilityState={{ disabled: dismissBusy }}
                disabled={dismissBusy}
                style={styles.hideButton}
                testID="moment-row-not-for-me"
              >
                <Text style={styles.hideText}>{TIMELINE_NOT_FOR_ME_TEXT}</Text>
              </TouchableOpacity>
            )}

            {/* FR-027: "stays among their highlights only if another reason still picks it" --
                Undo moves back beside whatever controls remain, rather than the row staying
                collapsed, once the refetch shows that is what happened. */}
            {showInlineUndo && (
              <TouchableOpacity
                onPress={handleUndo}
                accessibilityRole="button"
                accessibilityLabel={TIMELINE_UNDO_TEXT}
                accessibilityState={{ disabled: undoBusy }}
                disabled={undoBusy}
                style={styles.hideButton}
                testID="moment-row-inline-undo"
              >
                <Text style={styles.hideText}>{TIMELINE_UNDO_TEXT}</Text>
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
      {dismissFailed && !isDismissed && (
        <Text style={styles.markError} testID="moment-row-dismiss-error">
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

const useStyles = makeStyles((p) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  dismissedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  dismissedText: {
    color: p.timelineMuted,
    fontSize: 13,
    fontStyle: 'italic',
  },
  undoText: {
    color: p.primaryText,
    fontSize: 13,
    fontWeight: '700',
  },
  rowFocused: {
    backgroundColor: p.timelinePrimaryWashSoft,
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
    backgroundColor: p.timelineSurface,
  },
  body: {
    flex: 1,
  },
  text: {
    color: p.timelineText,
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
    backgroundColor: p.timelinePrimaryWash,
  },
  chipText: {
    color: p.timelineLink,
    fontSize: 11,
    fontWeight: '600',
  },
  when: {
    color: p.timelineMuted,
    fontSize: 12,
  },
  // 036 T030: whose row this is, on a list that mixes several people's. Not `flex`, and truncated
  // rather than wrapping, so the date beside it keeps its room however long a name is.
  owner: {
    color: p.timelineMuted,
    fontSize: 12,
    fontWeight: '600',
    maxWidth: 120,
    flexShrink: 1,
  },
  // 036 T030 fix round 1: where it was, last on the line. Truncated rather than wrapping, and
  // shrinking before the date does, so the *when* survives a long place name.
  place: {
    color: p.timelineMuted,
    fontSize: 12,
    maxWidth: 140,
    flexShrink: 1,
  },
  hiddenBadge: {
    color: p.timelineMuted,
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
    color: p.timelineStar,
    fontSize: 16,
  },
  hideButton: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  hideText: {
    color: p.timelineMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  markError: {
    color: p.timelineDanger,
    fontSize: 12,
    marginTop: -2,
    marginBottom: 6,
  },
  expandButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  expandText: {
    color: p.primaryText,
    fontSize: 12,
    fontWeight: '700',
  },
}));
