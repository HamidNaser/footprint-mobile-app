/**
 * 033 T009: `HighlightList` -- the year page's default view (FR-011): the server's own
 * highlight picks, dispatched one row per kind, in the server's own order, the empty-year text
 * when there are none (prototype state `quiet`), and "and N more memories from <year>" below
 * them, only when N is above zero (FR-015).
 *
 * <p>
 * <b>No network call, no sorting, no grouping lives here.</b> `highlights` is rendered exactly
 * as given -- `029`'s own `LifelineYearPage.jsx` holds the same rule ("loaded with
 * `view=highlights`, so this is the server's own picks for the year, in the server's own
 * order -- never re-sorted or re-grouped here"), and FR-025 asks this phone component to match
 * it.
 * </p>
 *
 * <p>
 * <b>Display only.</b> This task's brief is explicit that star/Hide/"Not for me" (Tasks 17/18)
 * and the expand-to-read-memory control (Tasks 13/14) are not built here -- see `MomentRow.js`'s
 * own header for the same boundary, which this file's rows inherit by simply not wiring those
 * props through yet.
 * </p>
 *
 * <p>
 * <b>033 T011: `onShowAll`, optional, is the way into Show all.</b> Given, it wraps "and N more
 * memories from &lt;year&gt;" in a `TouchableOpacity` -- the same control the web's own
 * `LifelineYearPage.jsx` wraps its "and N more" button around (`onShowAll`, there too); omitted,
 * the line stays plain, inert `Text`, exactly as every test before T011 already exercises. One
 * line, two states, never a second line added beside it -- there is nothing on the phone to
 * reach Show all through except this offer, the same way FR-008 gates it on the web.
 * </p>
 *
 * <p>
 * <b>033 T012: `onFocusMoment`/`focusedKey`, both optional, are the row-tap wiring (FR-008).</b>
 * Given `onFocusMoment`, a moment row is called with `(key, [highlight.moment])` and a trip row
 * with `(key, highlight.tripMembers || [])` -- `key` is this file's own existing
 * {@link highlightKey}, so the caller (`TimelineScreen.js`) can tell which row a later tap came
 * from without this file inventing a second identity for the same row. `focusedKey`, compared
 * against each row's own `key`, is what tells a row it is the one currently focused -- a
 * declared life event is dispatched to neither prop: it has no moments of its own to focus
 * (`momentsFromHighlights` already skips it for the same reason), so it stays exactly as
 * display-only as it already was.
 * </p>
 *
 * <p>
 * <b>Fix (review finding on T017): `onAfterWrite`, optional, forwarded to every moment and trip
 * row.</b> `MomentRow.js`/`TripRow.js` already call it once a star/Hide/trip-Hide write succeeds
 * (Task 17), but this file never accepted or forwarded the prop at all, so a write made from the
 * highlights list (the default view) had nothing to call -- the row's own optimistic override
 * then cleared back to the pre-write `moment.mark` with no refetch to bring it current (see
 * `MomentRow.js`'s own header). `TimelineScreen.js` is the caller that actually has
 * `dropAndRefetchYear`; this file only carries the prop through, same as `ShowAllList.js`
 * already does for its own rows.
 * </p>
 *
 * <h3>Judgment call: dispatch mirrors the web's own, field for field</h3>
 * <p>
 * `highlight.kind === 'moment'` -&gt; `MomentRow`; failing that, `highlight.event?.type ===
 * 'trip'` -&gt; `TripRow`; anything else is a declared life event -&gt; `LifeEventRow`. This is
 * the same three-way read `timelineModel.js`'s own `momentsFromHighlights` (T003) already uses,
 * and the same one the web's `HighlightRow` (`LifelineYearPage.jsx`) uses -- one shape read two
 * ways in this file (here, and transitively through `galleryItemsFromMoments` inside each row)
 * rather than two different ideas of what a highlight looks like.
 * </p>
 *
 * <p>
 * <b>033 T014: `onToggleExpand`/`expandedEntryId`/`currentUserId`/`onOpenInJournal`/
 * `onRowLayout` are the expand-to-read wiring (FR-018, FR-019), forwarded to a moment row only.</b>
 * A trip or a declared life event is not a single memory and carries no expand control of its own
 * (`MomentRow.js`'s own header draws the same boundary); only `highlight.kind === 'moment'` reads
 * any of these five. `expanded` is computed here as `expandedEntryId === highlight.moment.entryId`
 * rather than against this file's own {@link highlightKey}, because `TimelineScreen.js` tracks the
 * one open memory by its `entryId` (FR-018's "only one memory open at a time" is a fact about
 * entries, not about highlight rows), and a moment row's own key already equals its `entryId`
 * either way.
 * </p>
 *
 * <h3>Judgment call: the "reason" field's shape</h3>
 * <p>
 * The task brief allows treating a highlight's `reason` as an opaque label; reading the web's
 * own fixtures (`LifelineYearPage.highlights.test.jsx`, read with `git show
 * origin/main:...`, never edited) found it is not opaque at all -- it is
 * `{ kind: 'starred'|'story'|'first_visit'|'trip'|'life_event'|'gathering'|'none', peopleCount,
 * dismissKey, ... }`, the same shape on both clients (FR-025). `MomentRow.js`'s own exported
 * `reasonChipText` is where that vocabulary now lives on this client; Tasks 17/18 (dismiss
 * eligibility, keyed on `reason.kind === 'gathering' || reason.kind === 'trip'` plus
 * `reason.dismissKey`) can read it from there rather than re-deriving it.
 * </p>
 *
 * <h3>033 T018: `isOwnTimeline`/`personId`, forwarded to every moment and trip row (FR-014)</h3>
 * <p>
 * <b>Fix (review finding on T017): `TripRow.js` has carried an `isOwnTimeline` prop since that
 * task, gated its own Hide on it, and this file never forwarded one at all</b> -- the gap T17's
 * own reviewer flagged, meaning Hide never actually showed anywhere a real caller rendered this
 * list. `isOwnTimeline` defaults to `true` here (never `false`, the convention `TripRow.js`'s own
 * prop and this task's `MomentRow.js` addition both pin for "omitted") because this list has no
 * caller today that can ever show anyone's Timeline but the viewer's own -- `TimelineScreen.js`'s
 * own header notes PeopleRail (Task 23) as "the first thing that will ever call `setPersonId`" --
 * so "nothing said -&gt; assume it's mine" is the safe default, never "nothing said -&gt; assume
 * it's a stranger's". `personId`, forwarded unchanged and defaulting to `null`, is "the
 * Timeline's own personId" the dismiss call's own body requires
 * (`contracts/lifeline-trips-and-dismissal.md`, 029) -- a different id from `currentUserId`
 * above, which is the viewer's own.
 * </p>
 * <p>
 * <b>The two-layer "Undo survives the refetch" (FR-014, `029` FR-027).</b> `MomentRow.js`'s own
 * header lays out why a dismissed row cannot always carry its own placeholder forward: once the
 * dismissed item leaves the freshly re-fetched `highlights` array entirely (the guaranteed case
 * for a dismissed trip, `contracts/lifeline-trips-and-dismissal.md`), there is no row left
 * mounted to hold anything -- its whole subtree, and the `isDismissed` state inside it, unmounts
 * with it. `dismissedByKey` (a `Map<dismissKey, entryId|null>`) is this file's own second layer,
 * ported from the web's own `LifelineYearPage.jsx` (`029` fix round 1, `git show
 * origin/main:...`, never edited): every row that reports a dismiss through `onDismissed`, below,
 * is tracked here regardless of whether its own row is still mounted afterwards; every tracked
 * key whose highlight `isHighlightStillPresent` can no longer find in the fresh `highlights` gets
 * its own `DismissedHighlightPlaceholder`, appended after the ordinary rows -- never spliced back
 * into its old position, which the web's own fix-round note settled is "sufficient for FR-027's
 * 'in its place'" (`spec.md`'s "Changes during build", 029, 2026-12-02). A moment still present
 * under a different reason is left to its own row (`showInlineUndo` there); a trip is never still
 * present, so always ends up here. The tracked Map resets whenever `personId`/`year` changes --
 * a different year's dismissals are not a continuation of the last one's.
 * </p>
 */

import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import MomentRow from './MomentRow';
import TripRow from './TripRow';
import LifeEventRow from './LifeEventRow';
import { restoreCandidate } from '../../api/LifelineApi';
import {
  timelineMoreMemoriesText,
  TIMELINE_HIGHLIGHTS_EMPTY_TEXT,
  TIMELINE_HIGHLIGHTS_EMPTY_HINT_TEXT,
  TIMELINE_NOT_FOR_ME_TEXT,
  TIMELINE_UNDO_TEXT,
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
} from './timelineWording';

/** A stable key per highlight: a moment's own id, a trip's own dismiss key, or (a declared life
 * event has neither) its position -- the same fallback chain the web's own `highlightKey` uses,
 * stable within one render of one server-ordered list, which is all a key needs to be here. */
function highlightKey(highlight, index) {
  return highlight?.moment?.entryId || highlight?.reason?.dismissKey || `h-${index}`;
}

/**
 * 033 T018 (FR-014, `029` fix round 1): whether the item a viewer dismissed is still
 * represented *somewhere* in the freshly re-fetched `highlights` -- a moment by its own
 * `entryId` (present even if the reason that re-picked it has changed, `MomentRow.js`'s own
 * row-local "picked under another reason" case), a trip by its `dismissKey` (which never
 * changes, a trip having no `entryId` of its own, and no such fallback). Ported from the web's
 * own `LifelineYearPage.jsx` (`git show origin/main:...`, never edited).
 *
 * <p>
 * Used only to decide whether this file needs to synthesize its own placeholder: when this is
 * true, `MomentRow`/`TripRow` are still rendered for that highlight and already carry the right
 * placeholder themselves -- rendering a second one here would double it up.
 * </p>
 */
function isHighlightStillPresent(highlights, dismissKey, entryId) {
  if (entryId != null) {
    return highlights.some((h) => h?.kind === 'moment' && h?.moment?.entryId === entryId);
  }
  return highlights.some((h) => h?.event?.type === 'trip' && h?.reason?.dismissKey === dismissKey);
}

/**
 * 033 T018: this file's own "Not for me · Undo", for a dismissal whose highlight has left the
 * array entirely -- there is no `MomentRow`/`TripRow` left mounted to hold it (by definition: if
 * the row isn't in the array, there's no component to render it). Same words, same two calls
 * (`restoreCandidate`, then `onAfterWrite`) as the row-local placeholder it replaces. Ported from
 * the web's own `DismissedHighlightPlaceholder` (`LifelineYearPage.jsx`).
 */
function DismissedHighlightPlaceholder({ dismissKey, onRestored, onAfterWrite }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleUndo = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await restoreCandidate(dismissKey);
      onRestored(dismissKey);
      onAfterWrite?.();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [busy, dismissKey, onRestored, onAfterWrite]);

  return (
    <View testID="highlight-list-dismissed-placeholder">
      <View style={styles.dismissedRow}>
        <Text style={styles.dismissedText}>{TIMELINE_NOT_FOR_ME_TEXT}</Text>
        <TouchableOpacity
          onPress={handleUndo}
          accessibilityRole="button"
          accessibilityLabel={TIMELINE_UNDO_TEXT}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          testID="highlight-list-dismissed-undo"
        >
          <Text style={styles.undoText}>{TIMELINE_UNDO_TEXT}</Text>
        </TouchableOpacity>
      </View>
      {failed && (
        <Text style={styles.dismissedError} testID="highlight-list-dismissed-error">
          {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
        </Text>
      )}
    </View>
  );
}

export default function HighlightList({
  highlights,
  moreCount,
  year,
  onShowAll,
  onFocusMoment,
  focusedKey = null,
  onToggleExpand,
  expandedEntryId = null,
  currentUserId,
  onOpenInJournal,
  onRowLayout,
  onAfterWrite,
  // 033 T018 (FR-014): whose Timeline this is -- see this file's own header for why "omitted"
  // defaults to `true` here (never `false`), and why that is the opposite convention from the
  // one `MomentRow.js`/`TripRow.js` pin for their own, narrower prop.
  isOwnTimeline = true,
  // 033 T018: "the Timeline's own personId" the dismiss call needs. Forwarded unchanged.
  personId = null,
}) {
  const list = highlights || [];
  const moreText = timelineMoreMemoriesText(moreCount, year);

  // 033 T018 (FR-014, `029` fix round 1): dismissed-key tracking lives here, not in a row, so
  // "Not for me · Undo" survives the dismissed item leaving `highlights` entirely on a refetch.
  // See this file's own header. Map<dismissKey, entryId|null>.
  const [dismissedByKey, setDismissedByKey] = useState(() => new Map());

  // A different year -- or a different person's -- is a different set of dismissals, never a
  // continuation of the ones before it.
  useEffect(() => {
    setDismissedByKey(new Map());
  }, [personId, year]);

  const handleDismissed = useCallback((dismissKey, entryId) => {
    if (!dismissKey) return;
    setDismissedByKey((prev) => {
      if (prev.has(dismissKey)) return prev;
      const next = new Map(prev);
      next.set(dismissKey, entryId ?? null);
      return next;
    });
  }, []);

  const handleRestored = useCallback((dismissKey) => {
    setDismissedByKey((prev) => {
      if (!prev.has(dismissKey)) return prev;
      const next = new Map(prev);
      next.delete(dismissKey);
      return next;
    });
  }, []);

  // Tracked dismissals whose highlight did not come back in this fetch -- a dismissed trip,
  // always, or a memory dismissed as a gathering with no other reason left to pick it.
  // Anything still found is left to `MomentRow`/`TripRow` to render themselves, by
  // `highlightKey` above, exactly as before -- rendering a placeholder for it here too would
  // double it up.
  const missingDismissed = [...dismissedByKey.entries()]
    .filter(([dismissKey, entryId]) => !isHighlightStillPresent(list, dismissKey, entryId));

  return (
    <View style={styles.container} testID="highlight-list">
      {list.length === 0 && missingDismissed.length === 0 ? (
        <View style={styles.empty} testID="highlight-list-empty">
          <Text style={styles.emptyText}>{TIMELINE_HIGHLIGHTS_EMPTY_TEXT}</Text>
          <Text style={styles.emptyHint}>{TIMELINE_HIGHLIGHTS_EMPTY_HINT_TEXT}</Text>
        </View>
      ) : (
        <View style={styles.rows}>
          {list.map((highlight, index) => {
            const key = highlightKey(highlight, index);

            if (highlight?.kind === 'moment') {
              return (
                <MomentRow
                  key={key}
                  moment={highlight.moment}
                  reason={highlight.reason}
                  focused={focusedKey === key}
                  onPress={onFocusMoment ? () => onFocusMoment(key, highlight.moment ? [highlight.moment] : []) : undefined}
                  expanded={!!highlight.moment?.entryId && expandedEntryId === highlight.moment.entryId}
                  onToggleExpand={onToggleExpand}
                  currentUserId={currentUserId}
                  onOpenInJournal={onOpenInJournal}
                  onRowLayout={onRowLayout}
                  onAfterWrite={onAfterWrite}
                  isOwnTimeline={isOwnTimeline}
                  personId={personId}
                  onDismissed={handleDismissed}
                  onRestored={handleRestored}
                />
              );
            }

            if (highlight?.event?.type === 'trip') {
              return (
                <TripRow
                  key={key}
                  highlight={highlight}
                  focused={focusedKey === key}
                  onPress={onFocusMoment ? () => onFocusMoment(key, highlight.tripMembers || []) : undefined}
                  onAfterWrite={onAfterWrite}
                  isOwnTimeline={isOwnTimeline}
                  personId={personId}
                  onDismissed={handleDismissed}
                  onRestored={handleRestored}
                />
              );
            }

            return <LifeEventRow key={key} event={highlight?.event} />;
          })}

          {missingDismissed.map(([dismissKey]) => (
            <DismissedHighlightPlaceholder
              key={`dismissed-${dismissKey}`}
              dismissKey={dismissKey}
              onRestored={handleRestored}
              onAfterWrite={onAfterWrite}
            />
          ))}
        </View>
      )}

      {/* FR-015: no offer at all once every memory is already shown (moreCount 0, or absent).
          033 T011: this is the year page's own way into Show all -- `onShowAll`, given,
          makes it tappable (mirrors the web's own "and N more" button, `onShowAll` there
          too); omitted, it is plain text, the same "nothing listening -> nothing tappable"
          rule `YearHeader.js`'s `onTapYear` already follows. */}
      {!!moreText && (onShowAll ? (
        <TouchableOpacity
          onPress={onShowAll}
          accessibilityRole="button"
          accessibilityLabel={moreText}
          testID="highlight-list-show-all"
        >
          <Text style={styles.moreText}>{moreText}</Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.moreText}>{moreText}</Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  rows: {
    width: '100%',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
  },
  emptyText: {
    color: '#8AA0BC',
    fontSize: 14,
    textAlign: 'center',
  },
  emptyHint: {
    color: '#8AA0BC',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  moreText: {
    color: '#4361ee',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center',
  },
  dismissedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  dismissedText: {
    color: '#8AA0BC',
    fontSize: 13,
    fontStyle: 'italic',
  },
  undoText: {
    color: '#4361ee',
    fontSize: 13,
    fontWeight: '700',
  },
  dismissedError: {
    color: '#e05656',
    fontSize: 12,
    marginTop: -2,
    marginBottom: 6,
  },
});
