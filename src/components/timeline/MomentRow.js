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
 */

import React, { useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import DerivativeImage from '../media/DerivativeImage';
import MemoryPanel from './MemoryPanel';
import { formatMomentDate, galleryItemsFromMoments } from './timelineModel';
import {
  TIMELINE_REASON_CHIP_LABELS,
  timelineGatheringReasonText,
  TIMELINE_EXPAND_MEMORY_TEXT,
  TIMELINE_COLLAPSE_MEMORY_TEXT,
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
}) {
  const safeMoment = moment || {};
  const entryId = safeMoment.entryId;
  const thumb = galleryItemsFromMoments([safeMoment])[0] || null;
  const chipText = reasonChipText(reason);
  const when = formatMomentDate(safeMoment.date, safeMoment.datePrecision);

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
  return (
    <View onLayout={handleLayout} testID="moment-row-wrapper">
      {row}

      <View style={styles.controlsRow}>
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
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingBottom: 6,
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
