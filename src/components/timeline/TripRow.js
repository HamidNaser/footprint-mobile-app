/**
 * 033 T009: `TripRow` -- a detected trip, as a row in the year page's Highlights list (FR-011).
 *
 * <p>
 * Built alongside `MomentRow.js` rather than folded into it, mirroring the web's own
 * `TripRow.jsx`: a trip highlight has no `moment` of its own (`event.type === 'trip'`); its
 * thumbnail comes from the first photo among its member memories (`tripMembers`) instead of a
 * single moment's own, and -- unlike a starred moment -- its reason chip is always "Trip",
 * never computed from `reason.kind` (the web's own row hardcodes
 * `TIMELINE_REASON_CHIP_LABELS.trip` the same way; a trip's own `reason` here actually carries
 * `{ kind: 'life_event', lifeEventType: 'trip', ... }`, which is not a chip `MomentRow`'s own
 * `reasonChipText` would even recognise).
 * </p>
 *
 * <p>
 * <b>033 T017: the owner's one-click Hide is now built here (FR-013); "Not for me" (FR-014) is
 * still not -- that is Task 18's.</b> See this file's own header, below, for Hide's own rules.
 * </p>
 *
 * <p>
 * <b>033 T012: `onPress`/`focused`</b> -- the same row-tap wiring `MomentRow.js` carries, for the
 * same reason (FR-008): `HighlightList.js` wires `onPress` to focus the year page's photo area
 * on this trip's own `tripMembers`, and `focused` marks the row once it is. See `MomentRow.js`'s
 * own header for the full rule.
 * </p>
 *
 * <h3>033 T017: Hide, for every viewer, gated on whose Timeline this is (FR-013)</h3>
 * <p>
 * <b>This is the other half of the distinction `MomentRow.js`'s own header works through for
 * FR-012.</b> A trip highlight has several member memories and no single author to ask "is this
 * yours", so FR-013 gates Hide differently from a memory row's star/Hide: on whether the
 * Timeline being viewed is the viewer's own, not on authorship. The web's own, released
 * `TripRow.jsx` (`029`, `git show origin/main:src/pages/Timeline/components/TripRow.jsx`, never
 * edited) confirms it: `{isOwnTimeline && <button>Hide</button>}`, where `isOwnTimeline =
 * Boolean(person?.isSelf)` is computed once by `LifelineYearPage.jsx` from whose Timeline the
 * page is showing, never from who is in any particular highlight. This row takes the same
 * `isOwnTimeline` as a plain boolean prop rather than re-deriving it -- the caller (a later
 * task's `HighlightList.js`/`TimelineScreen.js` wiring) is where "whose Timeline" is actually
 * known.
 * </p>
 * <p>
 * Hide calls `LifelineApi.hideTrip(tripKey)` -- `029` FR-026's "applies for every viewer" --
 * never the per-entry mark API a memory's own Hide uses; the trip's own key is
 * `highlight.reason.dismissKey` (the same field a future "Not for me" would read, `029`'s own
 * `CandidateKey.ForTrip`). Failure (FR-027) says "Couldn't save. Try again" under the row and
 * leaves it exactly as it was -- there is no optimistic local state to revert here the way a
 * memory row's star/Hide has, because Hide only ever removes a trip from view once a refetch
 * confirms it; until then (or on failure) the row is simply what it already was.
 * </p>
 *
 * <h3>033 T018: "Not for me" / Undo, any OTHER viewer (FR-014, `029` FR-027)</h3>
 * <p>
 * A trip highlight is always a guess -- unlike `MomentRow.js`'s own `dismissEligible`, this
 * carries no `reason.kind` check: any trip row shown to a viewer who is not the owner
 * (`!isOwnTimeline`) carries "Not for me", full stop. Ported from the web's own, released
 * `TripRow.jsx` (`029`, `git show origin/main:src/pages/Timeline/components/TripRow.jsx`, never
 * edited), which carries no such check either.
 * </p>
 * <p>
 * <b>Dismissed is always the full placeholder, never the row with Undo beside other
 * controls.</b> A trip highlight has no "picked under another reason" fallback the way a memory
 * can (`MomentRow.js`'s own `showInlineUndo`) -- `029`'s own contract
 * (`contracts/lifeline-trips-and-dismissal.md`) is explicit that a dismissed trip "leaves their
 * highlights" outright -- so once `dismissCandidate` succeeds this row always shows the "Not for
 * me" placeholder with Undo in its place, the same two-layer FR-027 behaviour `MomentRow.js`'s
 * own header describes: this row holds it while the trip is still in the re-fetched list (which
 * in practice it rarely still is, trips having no other reason to be kept under), and
 * `HighlightList.js` is the layer that holds it once the trip has left the list entirely.
 * </p>
 * <p>
 * `onDismissed(dismissKey, null)`/`onRestored(dismissKey)` tell `HighlightList.js` a dismiss/
 * Undo landed -- `null` always, a trip having no `entryId` of its own to report (the same
 * `null` the web's own row reports). `personId`, forwarded unchanged, is "the Timeline's own
 * personId" the dismiss call's own body requires (`contracts/lifeline-trips-and-dismissal.md`).
 * </p>
 *
 * <h3>098 T030: legs, a dated title and the guessed mark (FR-011, FR-012, FR-017)</h3>
 * <p>
 * <b>`legsOpen` is local state, not lifted to a caller</b> -- unlike `MomentRow.js`'s own
 * `expanded`/`onToggleExpand` (controlled by `TimelineScreen.js` so only one memory panel is
 * ever open across the whole screen), nothing elsewhere needs to know or coordinate which trip
 * rows have their legs open, so there is no caller-visible prop for it at all.
 * </p>
 * <p>
 * <b>Ruling: the legs toggle is a sibling control, never nested inside the pressable `row`.</b>
 * The task brief's own suggestion was tapping the title/body area itself to open the legs, as a
 * "second, independent tap target" layered over the row that already carries `onPress` for
 * focus (FR-008). Tried as written, that means a `TouchableOpacity` nested inside the row's own
 * `TouchableOpacity` -- and React Native's real responder negotiation lets only the innermost
 * touchable answer a given tap, so a tap landing on that inner area would silently swallow the
 * outer row's `onPress`, never calling it. That is exactly the kind of dropped behaviour the
 * brief itself warned against rather than allowing silently. The fix taken here is the one this
 * file and `MomentRow.js` already use for every other control that must coexist with the row's
 * own tap (Hide, "Not for me", the expand button): a dedicated sibling button below the row,
 * `trip-row-legs-toggle`, wired to its own `legsOpen` state and nothing else. The row's own
 * `onPress` is completely unchanged by this task -- still only ever the caller's focus wiring,
 * never also toggling legs, and conversely the toggle never calls `onPress`. Both stay available
 * on every render, at the same time, which is what "coexist" turned out to mean once nesting was
 * ruled out. Rendered only when the trip actually has legs to show (an older/trip-less highlight
 * renders exactly as it already did before this task).
 * </p>
 * <p>
 * <b>Legs sort defensively by `from`.</b> 097's own contract (`contracts/trip-location-api.md`)
 * describes the `legs` array's shape but never promises server-side order, so this file sorts
 * by each leg's own `from` rather than trusting array position -- cheap insurance against FR-011
 * ("in time order") breaking on a future response that happens not to need the array reordered
 * at the source.
 * </p>
 * <p>
 * <b>Ruling (revised, final whole-branch review, Important 1): a leg is marked guessed by
 * joining `entryIds` against `tripMembers`.</b> The merged backend's `TripLegResponse` carries
 * `city`, `role`, `from`, `to`, `entryIds` and nothing else -- no per-leg guess flag, confirmed
 * against the real server contract, not the stub this file's previous ruling assumed might one
 * day grow one. `tripMembers` (each a `LifelineMomentResponse`) DOES carry `locationGuess`,
 * already gated server-side to the author only, and its own `entryId` is exactly what a leg's
 * `entryIds` names. So the join this file's previous ruling worried about getting wrong is not
 * optional -- it is the only data the server actually sends this mark through. `guessedEntryIds`
 * below builds the set once, from `tripMembers` alone; a leg is guessed when any of its
 * `entryIds` is in that set.
 * </p>
 * <p>
 * <b>Defense in depth: also gated on `isOwnTimeline`.</b> The server already strips
 * `locationGuess` from every `tripMembers` read but the author's own, so this gate is never the
 * thing actually keeping a guess private -- but `isOwnTimeline` already distinguishes "my own
 * Timeline" from "someone else's" for Hide/"Not for me" immediately below, and a guess is, by
 * definition, never something to show on someone else's Timeline either. Costs nothing and fails
 * closed rather than open if a future response shape ever disagrees with the server's own
 * promise. Kept on top of the join above, not instead of it.
 * </p>
 * <p>
 * <b>The dated title (FR-017, SC-007).</b> `trip.titleIsDates` picks between two readings of
 * `trip.title`: dates, shown exactly as the server sent them (`"Trip, 3 to 7 March"`, already
 * carrying its own "Trip" -- never a second "Trip to" prefixed on top, the contract is explicit
 * about this), or a place name, read the same way `event.title` always has been
 * (`timelineTripToText`, "Trip to Lisbon"). A highlight with no `trip` object at all --
 * everything before 097/098, including every fixture `TripRow.test.js` already uses -- falls
 * back to the pre-existing `event.title` reading unchanged; this task adds a reading for the new
 * field, it does not touch the old one. SC-007's "never blank, zero cases" is a defensive guard
 * on top of that, not the contract's normal case (the contract says the server always sends a
 * usable title); the fallback chain lands on the trip's own date range, then the already-
 * computed `when`, then the reason chip's own word, before ever rendering an empty string.
 * </p>
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import DerivativeImage from '../media/DerivativeImage';
import { hideTrip, dismissCandidate, restoreCandidate } from '../../api/LifelineApi';
import { formatMomentDate, galleryItemsFromMoments } from './timelineModel';
import {
  timelineTripToText,
  TIMELINE_REASON_CHIP_LABELS,
  TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT,
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
  TIMELINE_NOT_FOR_ME_TEXT,
  TIMELINE_UNDO_TEXT,
} from './timelineWording';
import {
  LOCATION_GUESS_WORD,
  LOCATION_GUESS_ONLY_YOU_TEXT,
  TIMELINE_TRIP_SHOW_WAY_TEXT,
  TIMELINE_TRIP_HIDE_WAY_TEXT,
  TIMELINE_TRIP_LEG_WAY_THERE_TEXT,
  TIMELINE_TRIP_LEG_WAY_BACK_TEXT,
  timelineTripLegDatesText,
  timelineTripLegEntriesText,
  timelineTripHomeNoteText,
} from './tripLocationWording';
import { monthNameShort } from '../../utils/periodDate';
import { makeStyles } from '../../theme/makeStyles';

const THUMB_SIZE = 48;

/** 098 T030 (FR-011): legs in time order -- see this file's own header for why this sorts
 * defensively by each leg's own `from` rather than trusting the server's array order. A leg
 * with no `from` sorts first, never dropped. */
function sortedLegs(legs) {
  if (!Array.isArray(legs)) return [];
  return [...legs].sort((a, b) => {
    const fa = a?.from || '';
    const fb = b?.from || '';
    if (fa < fb) return -1;
    if (fa > fb) return 1;
    return 0;
  });
}

/** 098-Q1 (answered B): a civil date as a stop's short day, "3 Mar" -- read straight from the
 * `YYYY-MM-DD` text, never through `Date`, so a day is never moved by a timezone. Empty when the
 * value is not a date. */
function legDay(civil) {
  if (typeof civil !== 'string') return '';
  const match = civil.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  const short = monthNameShort(match[2]);
  return short ? `${Number(match[3])} ${short}` : '';
}

/** 098-Q1 (answered B, prototype `phone-v3-trip.png`): the footnote under an opened trip, or
 * `null` when every member is on a leg. NOTE: the 097 server (`TripDetector.cs`) today builds a
 * trip's members and its legs from the same away-from-home entries, so every member is on a leg
 * and this note does not yet appear against the real server -- it starts showing once the server
 * sends the neighbouring home entries among `tripMembers`. Members on no leg are the entries at home before and
 * after the trip; their days, sorted and without repeats, go in the note. Civil `YYYY-MM-DD`
 * strings sort correctly as text. */
function homeNoteText(tripMembers, legs) {
  const inLegs = new Set(legs.flatMap((leg) => (Array.isArray(leg?.entryIds) ? leg.entryIds : [])));
  const home = (tripMembers || []).filter((m) => m && !inLegs.has(m.entryId));
  if (home.length === 0) return null;
  const sorted = home.map((m) => m.date).filter((d) => typeof d === 'string' && d).sort();
  // Repeats are dropped after formatting, so two spellings of one day can never both show.
  const days = [...new Set(sorted.map(legDay).filter(Boolean))];
  return timelineTripHomeNoteText(days.join(', '));
}

/** 098 T030 (FR-012, revised per final whole-branch review Important 1): the set of entry ids
 * that carry a guessed place, built from `tripMembers` alone -- the only place the server ever
 * sends `locationGuess` (a leg itself never carries one; see this file's own header). */
function guessedEntryIds(tripMembers) {
  const ids = new Set();
  (tripMembers || []).forEach((member) => {
    if (member?.locationGuess && member?.entryId != null) {
      ids.add(member.entryId);
    }
  });
  return ids;
}

/** 098 T030 (Acceptance Scenario 1): one leg's own line -- "on the way"/"on the way back"
 * before the place for the two road legs, the place alone for the `stay` leg in between,
 * modelled on the acceptance scenario's own phrasing ("on the way", the place, "on the way
 * back"). An unrecognised role (future-proofing) falls back to the place alone, same as
 * `stay`. */
function tripLegText(leg) {
  const city = leg?.city || '';
  if (leg?.role === 'way_there') {
    return city ? `${TIMELINE_TRIP_LEG_WAY_THERE_TEXT} · ${city}` : TIMELINE_TRIP_LEG_WAY_THERE_TEXT;
  }
  if (leg?.role === 'way_back') {
    return city ? `${TIMELINE_TRIP_LEG_WAY_BACK_TEXT} · ${city}` : TIMELINE_TRIP_LEG_WAY_BACK_TEXT;
  }
  return city;
}

/** 098 T030 (SC-007, defensive): a non-blank fallback for when `trip.title` is somehow empty --
 * not the contract's normal case (the server always sends a usable title), but SC-007 asks for
 * "zero cases" of a blank title, so this is tested rather than assumed. Not a recreation of the
 * server's own "Trip, 3 to 7 March" formatting -- just a plain, always-non-empty date range. */
function tripDateRangeFallback(trip) {
  const start = formatMomentDate(trip?.start, 'day');
  const end = formatMomentDate(trip?.end, 'day');
  if (start && end) return `${TIMELINE_REASON_CHIP_LABELS.trip}, ${start} – ${end}`;
  return start || end || '';
}

/** 098 T030 (FR-017, SC-007): the trip's own title. See this file's own header ("The dated
 * title") for the full reasoning -- `trip.titleIsDates` picks between showing `trip.title`
 * exactly as the server sent it (dates) or running it through the pre-existing `Trip to <title>`
 * reading (a place name). No `trip` object at all (pre-097/098 data) keeps the exact pre-
 * existing behaviour: reading `event.title` the same way this file always has. */
function tripTitleText(event, trip) {
  if (!trip) return timelineTripToText(event?.title);

  if (trip.titleIsDates) {
    return trip.title
      || tripDateRangeFallback(trip)
      || timelineTripToText(event?.title)
      || TIMELINE_REASON_CHIP_LABELS.trip;
  }

  const text = timelineTripToText(trip.title || event?.title);
  return text || tripDateRangeFallback(trip) || TIMELINE_REASON_CHIP_LABELS.trip;
}

/** The first photo among the trip's own member memories, as a gallery item ready for
 * `DerivativeImage`; `null` when none. Reuses `galleryItemsFromMoments` (T003) rather than a
 * second thumbnail helper -- a trip member is itself a moment, and that function already knows
 * how to pick one photo off a moment (its own `media`, falling back to `photos`). */
export function firstTripPhoto(tripMembers) {
  return galleryItemsFromMoments(tripMembers)[0] || null;
}

export default function TripRow({
  highlight,
  // 036 T030 (FR-013, SC-001): whose row this is, drawn on the meta line after the "Trip" chip
  // and before the date -- "Trip · You · 9 Jun" -- for a list that mixes several people's rows.
  // Same year passes it; a person's own year page passes nothing and the row is exactly what it
  // was (FR-031, SC-007). See `MomentRow.js`, which takes the same prop for the same reason.
  ownerName = '',
  // 036 T030 fix round 1 (FR-013, SC-001): where the trip was, last on the meta line, after the
  // date -- "Trip · You · 9 Jun · Lisbon", the approved `month` state's own order. The caller
  // supplies it (a trip has no place of its own on the read -- `SameYearList.js` takes the first
  // of its member memories that has one, the same way this file's own `firstTripPhoto` takes the
  // first member photo). Omitted on a person's own year page, and then nothing is drawn (FR-031,
  // SC-007). See `MomentRow.js`, which takes the same prop for the same reason.
  placeName = '',
  focused = false,
  onPress,
  // 033 T017 (FR-013): whose Timeline this is -- see this file's own header for why Hide is
  // gated on this, never on authorship the way a memory row's star/Hide is (FR-012).
  isOwnTimeline = false,
  // 033 T017: called with no arguments once Hide succeeds -- the same "caller closes over
  // dropAndRefetchYear, or leaves it unwired" contract `MomentRow.js`'s own `onAfterWrite`
  // documents; see that file's own header for why this row has no `personId`/`year` to call it
  // with itself.
  onAfterWrite,
  // 033 T018 (FR-014): "the Timeline's own personId" the dismiss call needs (contracts/
  // lifeline-trips-and-dismissal.md, 029).
  personId = null,
  // 033 T018: told once a dismiss/Undo actually lands, so `HighlightList.js`'s own tracking
  // (which survives this row vanishing entirely on a refetch) stays in step. See this file's
  // own header.
  onDismissed = null,
  onRestored = null,
}) {
  const styles = useStyles();
  const safeHighlight = highlight || {};
  const event = safeHighlight.event || {};
  const tripMembers = safeHighlight.tripMembers || [];
  const tripKey = safeHighlight.reason?.dismissKey || null;
  const thumb = firstTripPhoto(tripMembers);
  // 098 T030 (FR-011, FR-017): the new `trip` sub-object -- `undefined`/`null` for a highlight
  // from before 097/098, which this file reads exactly as it always has (see `tripTitleText`).
  const trip = safeHighlight.trip || null;
  const legs = sortedLegs(trip?.legs);
  // 098 T030 (FR-012, revised): the real join -- see this file's own header for why a leg
  // itself never carries a guess flag.
  const guessedIds = guessedEntryIds(tripMembers);
  const homeNote = legs.length > 0 ? homeNoteText(tripMembers, legs) : null;
  const title = tripTitleText(event, trip);
  const when = formatMomentDate(event.date, event.precision);

  const [hideBusy, setHideBusy] = useState(false);
  const [hideFailed, setHideFailed] = useState(false);

  // 098 T030 (FR-011, Acceptance Scenario 1): whether the legs list is open -- local only, and
  // a sibling control's own state, never the row's `onPress`/focus wiring. See this file's own
  // header ("Ruling: the legs toggle is a sibling control...") for why.
  const [legsOpen, setLegsOpen] = useState(false);
  const handleToggleLegs = useCallback(() => {
    setLegsOpen((prev) => !prev);
  }, []);

  // 033 T017 (FR-013, FR-027): the owner's one-click Hide, for every viewer -- the trip-hide
  // API, never the per-entry mark API. No optimistic local state: see this file's own header
  // for why "leave the row as it was" needs none here.
  const handleHide = useCallback(async () => {
    if (hideBusy || !tripKey) return;
    setHideBusy(true);
    setHideFailed(false);
    try {
      await hideTrip(tripKey);
      onAfterWrite?.();
    } catch {
      setHideFailed(true);
    } finally {
      setHideBusy(false);
    }
  }, [hideBusy, tripKey, onAfterWrite]);

  // 033 T018 (FR-014): "Not for me" / Undo, any OTHER viewer -- a trip is always a guess, so
  // (unlike `MomentRow.js`'s own `dismissEligible`) this carries no `reason.kind` check. See
  // this file's own header for why a dismissed trip is always the full placeholder.
  const [isDismissed, setIsDismissed] = useState(false);
  const [dismissBusy, setDismissBusy] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const [dismissFailed, setDismissFailed] = useState(false);

  const handleDismiss = useCallback(async () => {
    if (dismissBusy || !tripKey) return;
    setDismissBusy(true);
    setDismissFailed(false);
    try {
      await dismissCandidate(tripKey, personId);
      setIsDismissed(true);
      // A trip highlight has no entryId of its own -- `null`, always (see this file's own
      // header for why `HighlightList.js` can only ever find it back by `tripKey`).
      onDismissed?.(tripKey, null);
      onAfterWrite?.();
    } catch {
      setDismissFailed(true);
    } finally {
      setDismissBusy(false);
    }
  }, [dismissBusy, tripKey, personId, onDismissed, onAfterWrite]);

  const handleUndo = useCallback(async () => {
    if (undoBusy || !tripKey) return;
    setUndoBusy(true);
    setDismissFailed(false);
    try {
      await restoreCandidate(tripKey);
      setIsDismissed(false);
      onRestored?.(tripKey);
      onAfterWrite?.();
    } catch {
      setDismissFailed(true);
    } finally {
      setUndoBusy(false);
    }
  }, [undoBusy, tripKey, onRestored, onAfterWrite]);

  // 029 FR-027 (see this file's own header): a trip's dismissal is always the full
  // placeholder -- there is no "picked under another reason" fallback a trip can keep its
  // normal row under the way a memory can (`MomentRow.js`'s own `showInlineUndo`).
  if (isDismissed) {
    return (
      <View testID="trip-row-dismissed-placeholder">
        <View style={styles.dismissedRow} testID="trip-row-dismissed">
          <Text style={styles.dismissedText}>{TIMELINE_NOT_FOR_ME_TEXT}</Text>
          <TouchableOpacity
            onPress={handleUndo}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_UNDO_TEXT}
            accessibilityState={{ disabled: undoBusy }}
            disabled={undoBusy}
            testID="trip-row-undo"
          >
            <Text style={styles.undoText}>{TIMELINE_UNDO_TEXT}</Text>
          </TouchableOpacity>
        </View>
        {dismissFailed && (
          <Text style={styles.hideError} testID="trip-row-dismiss-error">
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
        <Text style={styles.text} numberOfLines={2} testID="trip-row-title">{title}</Text>
        <View style={styles.meta}>
          <View style={styles.chip}>
            <Text style={styles.chipText}>{TIMELINE_REASON_CHIP_LABELS.trip}</Text>
          </View>
          {!!ownerName && (
            <Text style={styles.owner} numberOfLines={1} testID="trip-row-owner">
              {ownerName}
            </Text>
          )}
          {!!when && <Text style={styles.when}>{when}</Text>}
          {!!placeName && (
            <Text style={styles.place} numberOfLines={1} testID="trip-row-place">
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
      testID="trip-row"
    >
      {content}
    </TouchableOpacity>
  ) : (
    <View style={[styles.row, focused && styles.rowFocused]} testID="trip-row">
      {content}
    </View>
  );

  // 033 T017 (FR-013): Hide is a sibling of the pressable row above, never nested inside it --
  // the same boundary `MomentRow.js`'s own controls draw, and for the same reason (a button
  // cannot nest inside another). Carried on one's own Timeline only.
  //
  // 033 T018 (FR-014): "Not for me" is the other viewer's own equivalent, on the row the same
  // way -- never both at once, since `isOwnTimeline` tells the two apart exactly as it already
  // does for Hide (`showOwnControls`'s own distinction on `MomentRow.js`, here with no
  // authorship question at all: a trip has several members and no single author to ask).
  return (
    <View testID="trip-row-wrapper">
      {row}

      {/* 098 T030 (FR-011): a sibling of the pressable row above, never nested inside it -- see
          this file's own header for why. Rendered only when there is actually a way to show;
          an older/trip-less highlight renders exactly as it did before this task. */}
      {legs.length > 0 && (
        <View style={styles.legsSection}>
          <TouchableOpacity
            onPress={handleToggleLegs}
            accessibilityRole="button"
            accessibilityLabel={legsOpen ? TIMELINE_TRIP_HIDE_WAY_TEXT : TIMELINE_TRIP_SHOW_WAY_TEXT}
            accessibilityState={{ expanded: legsOpen }}
            style={styles.legsToggle}
            testID="trip-row-legs-toggle"
          >
            <Text style={styles.legsToggleText}>
              {legsOpen ? TIMELINE_TRIP_HIDE_WAY_TEXT : TIMELINE_TRIP_SHOW_WAY_TEXT}
            </Text>
          </TouchableOpacity>

          {legsOpen && (
            <View style={styles.legs} testID="trip-row-legs">
              {legs.map((leg, index) => {
                // 098 T030 (FR-012, revised per final whole-branch review Important 1): see
                // this file's own header ("Ruling (revised...)") -- guessed-ness is joined from
                // `tripMembers` via `entryIds`, gated on `isOwnTimeline` too (defense in depth;
                // the server already strips `locationGuess` for every other viewer).
                const dates = timelineTripLegDatesText(legDay(leg?.from), legDay(leg?.to));
                const count = timelineTripLegEntriesText(Array.isArray(leg?.entryIds) ? leg.entryIds.length : 0);
                const guessed = isOwnTimeline
                  && Array.isArray(leg?.entryIds)
                  && leg.entryIds.some((id) => guessedIds.has(id));
                return (
                  <View
                    key={leg?.entryIds?.[0] || `${leg?.role || 'leg'}-${index}`}
                    style={styles.leg}
                    testID="trip-row-leg"
                  >
                    {/* 098-Q1 (answered B): the stop's day(s) and entry count, as pictured. */}
                    {dates ? (
                      <Text style={styles.legDates} testID="trip-row-leg-dates">{dates}</Text>
                    ) : null}
                    <Text style={styles.legText} testID="trip-row-leg-text">
                      {tripLegText(leg)}{guessed ? ` · ${LOCATION_GUESS_WORD}` : ''}
                    </Text>
                    {count ? (
                      <Text style={styles.legCount} testID="trip-row-leg-count">{count}</Text>
                    ) : null}
                    {guessed && (
                      <Text style={styles.legGuessNote} testID="trip-row-leg-guess">
                        {LOCATION_GUESS_ONLY_YOU_TEXT}
                      </Text>
                    )}
                  </View>
                );
              })}
              {homeNote ? (
                <Text style={styles.legsHomeNote} testID="trip-row-legs-home-note">{homeNote}</Text>
              ) : null}
            </View>
          )}
        </View>
      )}

      <View style={styles.controlsRow}>
        {isOwnTimeline ? (
          <TouchableOpacity
            onPress={handleHide}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT}
            accessibilityState={{ disabled: hideBusy }}
            disabled={hideBusy}
            style={styles.hideButton}
            testID="trip-row-hide"
          >
            <Text style={styles.hideText}>{TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={handleDismiss}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_NOT_FOR_ME_TEXT}
            accessibilityState={{ disabled: dismissBusy }}
            disabled={dismissBusy}
            style={styles.hideButton}
            testID="trip-row-not-for-me"
          >
            <Text style={styles.hideText}>{TIMELINE_NOT_FOR_ME_TEXT}</Text>
          </TouchableOpacity>
        )}
      </View>

      {hideFailed && (
        <Text style={styles.hideError} testID="trip-row-hide-error">
          {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
        </Text>
      )}
      {dismissFailed && (
        <Text style={styles.hideError} testID="trip-row-dismiss-error">
          {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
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
  // 036 T030 fix round 1: where it was, last on the line -- same rule as `MomentRow.js`'s own.
  place: {
    color: p.timelineMuted,
    fontSize: 12,
    maxWidth: 140,
    flexShrink: 1,
  },
  // 098 T030 (FR-011): the legs toggle and, once open, the legs list -- a sibling section
  // below the row, never nested inside its own `TouchableOpacity`. See this file's own header.
  legsSection: {
    paddingBottom: 4,
  },
  legsToggle: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  legsToggleText: {
    color: p.timelineLink,
    fontSize: 12,
    fontWeight: '600',
  },
  legs: {
    marginTop: 4,
    gap: 6,
  },
  leg: {
    paddingLeft: THUMB_SIZE + 10,
  },
  legDates: {
    color: p.timelineText,
    fontSize: 13,
    fontWeight: '700',
  },
  legText: {
    color: p.timelineText,
    fontSize: 13,
  },
  legCount: {
    color: p.timelineMuted,
    fontSize: 12,
    marginTop: 1,
  },
  legsHomeNote: {
    paddingLeft: THUMB_SIZE + 10,
    color: p.timelineMuted,
    fontSize: 11,
    marginTop: 2,
  },
  legGuessNote: {
    color: p.timelineMuted,
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 1,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingBottom: 6,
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
  hideError: {
    color: p.timelineDanger,
    fontSize: 12,
    marginTop: -2,
    marginBottom: 6,
  },
}));
