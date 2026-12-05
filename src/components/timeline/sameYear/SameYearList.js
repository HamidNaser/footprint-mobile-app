/**
 * 036 T017 -- Same year's memory list: the part of the year page beneath T014's photos. Every
 * shown person's highlights under month headings, January to December, with "Sometime in {year}"
 * last and each row wrapped with its owner's face and name; a count line for a group in which a
 * person has memories and no highlight of their own; "<name>: and N more" opening that person's
 * own full list, plain, with **Back to highlights**; each person's loading, failed and gap parts;
 * and what tapping a row does (FR-013 to FR-016, FR-018, FR-026).
 *
 * <p>
 * Its Generations counterpart is `tl/HighlightList.js` (033 T009), and the difference is the same
 * one difference the whole feature has: <b>Same year lists three people's memories in one list,
 * where a person's own year page lists one person's.</b> So every listed item carries its owner's
 * face and name (FR-013, SC-001: "For every photo, map place and listed item, a reader can say
 * whose it is without tapping"), which `HighlightList` needs nowhere -- there is only ever one
 * owner there -- and the two offers below the rows ("and N more", and the count lines) are
 * per-person rather than the single "and N more memories from {year}" that list has.
 * </p>
 *
 * <h3>It decides nothing: every rule here is T003/T004's, applied</h3>
 * <p>
 * This file is presentational in exactly the sense `SameYearPhotos.js` (T014) is. In particular it
 * does <b>not</b> group, does not pick highlights, does not count "beyond those shown" and does
 * not work out what a tap means:
 * </p>
 * <ul>
 *   <li>{@link listGroups} -- the month headings, their order, which row sits in which group,
 *   "Sometime in {year}" last, and the count lines with their own wording (FR-013 to FR-015). This
 *   component renders its `{ key, label, items }` groups and its `highlight`/`count` rows exactly
 *   as given;</li>
 *   <li>{@link andMoreOffers} -- who has memories beyond those shown and what the offer says
 *   (FR-016). Never a count worked out here;</li>
 *   <li>{@link personFullList} -- whose full list is open, which memories are in it and which
 *   group it opens at (FR-016);</li>
 *   <li>{@link tapRow} -- the whole of FR-018, in one answer: the row's own first photo, the shown
 *   month, a year-only row returning to the whole year, and a row with no photos making its owner
 *   current with the no-photos note. This file calls it and hands the answer to T007's
 *   `applyRowTap`; it holds no selection and no month of its own;</li>
 *   <li>{@link gapWording} -- the whole of FR-026, so that a person's part of this list says the
 *   same words in the same order as their card and their photo row.</li>
 * </ul>
 * <p>
 * <b>Which memories are highlights is the server's own pick</b>, rendered in the order
 * {@link listGroups} places them, never re-picked here -- the same rule `HighlightList.js` states
 * for a person's own year page and FR-013 binds this list to ("Which memories are highlights MUST
 * be the same as on a person's own year page").
 * </p>
 *
 * <h3>FR-016's "no reason labels and no 'Not for me'" is a property of what is handed over</h3>
 * <p>
 * The full list behind "and N more" is `tl/ShowAllList.js` (033 T010), given
 * {@link personFullList}'s own `moments` -- which is the `view=all` read's own array, by identity:
 * ordinary memories, already flattened out of any trip. `ShowAllList` renders each through
 * `MomentRow` with `reason={null}`, and a reason is the only thing that can produce a chip or
 * "Not for me" at all (`MomentRow.js`'s own dismiss gate is
 * `(reason.kind === 'gathering' || reason.kind === 'trip') && reason.dismissKey`). So neither is
 * stripped here, and neither could be re-introduced here: this file passes the plain read to the
 * component that already behaves that way, exactly as a person's own year page does, and passes
 * no `isOwnTimeline`/`hiddenTrips` either, so the owner's "Hidden trips" section (033 T019) is not
 * part of it. `sameYearModel.js`'s own header sets out the same reasoning for the model half.
 * </p>
 *
 * <h3>What is deliberately not here</h3>
 * <ul>
 *   <li><b>Dismissal -- "Not for me", its Undo and `DismissedPlaceholder`.</b> `tasks.md` puts it
 *   on T026 ("keep dismissed picks for the page and draw `DismissedPlaceholder` for every row with
 *   that dismiss key, restored by its Undo"), with T007's `dismissed`/`dismiss`/`restore` already
 *   waiting for it. So no row here is given `personId`, `onDismissed` or `onRestored`, which is
 *   the same "not wired through yet" boundary `HighlightList.js` itself kept between 033 T009 and
 *   T018.
 *   <p>
 *   ⚠ <b>One consequence worth stating rather than discovering later: `TripRow` draws its own
 *   "Not for me" whenever its highlight carries a trip `reason` with a `dismissKey`</b>, which is
 *   the row's own behaviour and cannot be switched off from outside it. Until T025 hands each
 *   person's rows their `personId`, a trip row tapped here would call `dismissCandidate(key,
 *   null)` -- a write that fails and says "Couldn't save. Try again" on the row rather than
 *   dismissing anything. `HighlightList.js` has exactly the same shape (its `personId` defaults to
 *   `null` too, and `TimelineScreen.js` is what supplies one); T025/T026 are where Same Year's own
 *   `personId` and the page-wide dismissal arrive.</p></li>
 *   <li><b>Opening a memory in place</b> (`MemoryPanel`, FR-019) is T025, which is also where a
 *   row gains `currentUserId`/`isOwnTimeline` and its own star/Hide.</li>
 *   <li><b>"show above" on a month heading</b>, and scrolling the list to a picked month, is T022
 *   (FR-023) -- the prototype's own headings carry it, and it is named on that task's line, not on
 *   this one's.</li>
 *   <li><b>Tapping the face beside a listed memory to show one person</b> is T027 (FR-017). The
 *   face is drawn here, with no handler on it, for that task to wire.</li>
 * </ul>
 *
 * <h3>Judgment calls</h3>
 * <ul>
 *   <li><b>The owner's face sits to the left of the row with their name beneath it.</b> The
 *   approved prototype puts the face left of each row and the owner's name inside the row's own
 *   meta line ("Sami · 14 Oct · Amman") -- but that line is built inside `MomentRow`/`TripRow`,
 *   which take no owner of their own and are shared with Generations, where there is no owner to
 *   say. Rather than fork three row components for one word, the name is drawn in this file's own
 *   wrapper, under the face. Content and taps are the prototype's; the exact place of the name is
 *   the difference, and T030 is the task that compares every state against its picture.</li>
 *   <li><b>A declared life event's row is not tappable</b>, exactly as in `HighlightList.js`,
 *   where a life event is dispatched to neither `onFocusMoment` nor anything else: it has no
 *   memories of its own to show a photo from, and FR-018 names "a memory's or trip's row". A
 *   person whose only item in a group is a life event therefore has nothing to tap there, which is
 *   the same answer that list already gives.</li>
 *   <li><b>A person's gap part is drawn above the month headings, not among them.</b> It is what
 *   explains their absence from every heading below it -- "Couldn't load · Try again" after the
 *   list would read as a footnote to memories that are not there. `data-model.md` states no place
 *   for it.</li>
 *   <li><b>The gap is worded for the whole year, never for the picked month.</b> FR-023 keeps this
 *   list on the whole year while a month is picked ("the list MUST keep the whole year"), so the
 *   period its words name is the year. The photo row above it is the part that speaks for the
 *   picked month, and `SameYearPhotos.js` words its own gap accordingly.</li>
 *   <li><b>Nothing listening means nothing tappable</b>, as everywhere else in this feature: a
 *   failed person's own words are a plain `Text` with no `onRetryPerson` wired, never a
 *   `Touchable` that swallows the touch and does nothing.</li>
 *   <li><b>No scroller of its own.</b> The page scrolls (T019), and T022 is what scrolls it to a
 *   month -- the same boundary `SameYearPhotos.js` keeps. `ShowAllList` brings its own `FlatList`,
 *   which is that component's own long-standing choice (033 T010).</li>
 * </ul>
 */

import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Avatar from '../../Avatar';
import LifeEventRow from '../LifeEventRow';
import MomentRow from '../MomentRow';
import ShowAllList from '../ShowAllList';
import TripRow from '../TripRow';
import {
  SameYearGapKind,
  SameYearStatus,
  andMoreOffers,
  gapWording,
  listGroups,
  personFullList,
  tapRow,
  yearHasSomething,
} from './sameYearModel';

const MUTED = '#8AA0BC';
const HEADING = '#d8a657';
const LINK = '#4361ee';

const OWNER_FACE_SIZE = 28;
const GAP_FACE_SIZE = 24;

const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/** A read nobody has started, for a column with no overview entry: loading, never an empty ready
 * one (FR-027, and the same default `useSameYearData` and `SameYearPhotos.js` both apply). */
const LOADING_READ = Object.freeze({ status: SameYearStatus.LOADING, overview: null });

/** The overview's year rows out of either read shape -- `{ years }` or `{ overview: { years } }`.
 * `sameYearModel`'s own copy is private to that module; `SameYearYears.js` and
 * `SameYearPhotos.js` already keep the same four lines for the same reason. */
function yearRowsOf(read) {
  if (Array.isArray(read?.years)) return read.years;
  if (Array.isArray(read?.overview?.years)) return read.overview.years;
  return [];
}

/** The first of the values that is a real year the backend knows -- its `0` means "unknown". */
function firstKnownYear(...values) {
  for (const value of values) {
    if (Number.isInteger(value) && value > 0) return value;
  }
  return null;
}

/**
 * One shown person's name, face and gap for this list -- `gapWording`'s own answer and nothing of
 * this file's own. The column's person comes first and the overview's second, the same order
 * `SameYearPhotos.js` and `SameYearYears.js` read them in: the overview is where the birth and
 * death years live, and the column's person is all there is until it lands.
 */
function describePerson(entry, input) {
  const { column, person } = entry;
  const { byColumn, overviewByColumn, statusByColumn, year } = input;

  const read = (overviewByColumn && overviewByColumn[column]) || LOADING_READ;
  const fromOverview = read.overview?.person || null;
  const data = (byColumn && byColumn[column]) || {};
  const moments = Array.isArray(data.moments) ? data.moments : [];
  const highlights = Array.isArray(data.highlights) ? data.highlights : [];

  const yearRow = yearRowsOf(read).find((row) => row?.year === year) || null;
  const status = statusByColumn?.[column] || read.status || SameYearStatus.LOADING;

  // "Has something" for the year -- the list keeps the whole year even while a month is picked
  // (FR-023). The overview's own row, or, for a person whose year read landed before their
  // overview did, what that read itself holds.
  const hasSomething = yearHasSomething(yearRow) || moments.length > 0 || highlights.length > 0;

  return {
    column,
    person,
    name: person?.name || fromOverview?.name || '',
    avatar: person?.avatar ?? fromOverview?.avatar ?? null,
    gap: gapWording({
      status,
      hasSomething,
      birthYear: firstKnownYear(fromOverview?.birthYear, person?.birthYear),
      deathYear: firstKnownYear(fromOverview?.deathYear, person?.deathYear),
      year,
    }),
  };
}

/** Whose a listed item is, with their face -- FR-013's "each with its owner's face and name", and
 * SC-001. Drawn with no handler of its own: tapping it to show one person alone is T027. */
function Owner({ who, testID }) {
  return (
    <View style={styles.owner} testID={testID} accessible accessibilityLabel={who?.name || ''}>
      <Avatar src={who?.avatar} name={who?.name || ''} size={OWNER_FACE_SIZE} />
      <Text style={styles.ownerName} numberOfLines={1}>{who?.name || ''}</Text>
    </View>
  );
}

/**
 * Same year's memory list.
 *
 * @param {object} props
 * @param {Array<{column: number, person: object}>} [props.shown] who is on screen, in column
 *   order -- `sameYearModel.shownColumns`' own answer (FR-007).
 * @param {Array<object>|object} [props.byColumn] `useSameYearData().byColumn`.
 * @param {Object<number, object>} [props.overviewByColumn] `useSameYearData().overviewByColumn`.
 * @param {Object<number, string>} [props.statusByColumn] one combined status per column.
 * @param {number} [props.year] the open year.
 * @param {number|null} [props.month] the picked month 1-12, or `null` for the whole year. Read
 *   only by {@link tapRow} -- the list itself always shows the whole year (FR-023).
 * @param {{keys?: object, largeColumn?: number|null}} [props.selection] T007's own selection,
 *   handed to {@link tapRow}.
 * @param {{column: number, month?: number|'sometime'}|null} [props.showAllFor] T007's own
 *   `showAllFor`: whose full list is open, and where it opens (FR-016).
 * @param {(moment: object) => object|null} [props.authorOf] forwarded to `personMedia` through
 *   {@link tapRow}.
 * @param {(column: number, month?: number|'sometime') => void} [props.onShowAllForPerson] T007's
 *   `showAllForPerson` -- an "and N more" offer (no month) or a count line (its own group).
 * @param {() => void} [props.onBackToHighlights] T007's `backToHighlights`.
 * @param {(answer: object, row: object) => void} [props.onRowTap] T007's `applyRowTap`, given
 *   {@link tapRow}'s whole answer (FR-018). The second argument is the row that was tapped, for a
 *   caller that wants it; `applyRowTap` ignores it.
 * @param {(column: number) => void} [props.onRetryPerson] "Couldn't load · Try again".
 * @param {object} [props.style] merged onto the root view.
 */
export default function SameYearList({
  shown,
  byColumn,
  overviewByColumn,
  statusByColumn,
  year,
  month,
  selection,
  showAllFor,
  authorOf,
  onShowAllForPerson,
  onBackToHighlights,
  onRowTap,
  onRetryPerson,
  style,
}) {
  const shownList = useMemo(
    () => (Array.isArray(shown) ? shown : []).filter(
      (entry) => entry && Number.isInteger(entry.column),
    ),
    [shown],
  );

  /** FR-016: the one person's full list, when one is open -- `null` otherwise, and `null` too for
   * a person who is no longer among the shown people, which `personFullList` already decides. */
  const fullList = useMemo(
    () => personFullList({ shown: shownList, byColumn, year, showAllFor }),
    [shownList, byColumn, year, showAllFor],
  );

  const groups = useMemo(
    () => listGroups({ shown: shownList, byColumn, year }),
    [shownList, byColumn, year],
  );

  const offers = useMemo(
    () => andMoreOffers({ shown: shownList, byColumn }),
    [shownList, byColumn],
  );

  const people = useMemo(
    () => shownList.map((entry) => describePerson(entry, {
      byColumn, overviewByColumn, statusByColumn, year,
    })),
    [shownList, byColumn, overviewByColumn, statusByColumn, year],
  );

  /** Who one column is, for the face and name beside their listed items. */
  const whoAt = useCallback(
    (column) => people.find((who) => who.column === column) || null,
    [people],
  );

  /** FR-018, in one call: T004 decides, T007 applies. Nothing is decided here. */
  const handleRowTap = useCallback((row) => {
    const answer = tapRow({ selection, row, byColumn, month, authorOf });
    onRowTap?.(answer, row);
  }, [selection, byColumn, month, authorOf, onRowTap]);

  // -------------------------------------------------------------------------------------------
  // FR-016: one person's own year, plain -- see this file's header for why nothing is stripped.
  // -------------------------------------------------------------------------------------------

  if (fullList) {
    return (
      <View style={[styles.container, style]} testID="same-year-list">
        <View style={styles.showAll} testID="same-year-list-show-all">
          <ShowAllList
            person={fullList.person}
            year={fullList.year}
            moments={fullList.moments}
            onBack={onBackToHighlights}
            initialGroupKey={fullList.startKey}
          />
        </View>
      </View>
    );
  }

  // -------------------------------------------------------------------------------------------
  // The month-grouped highlights (FR-013 to FR-015), with each person's own gap parts (FR-026).
  // -------------------------------------------------------------------------------------------

  const renderRow = (item) => {
    const highlight = item.highlight;

    if (highlight?.kind === 'moment') {
      return (
        <MomentRow
          moment={highlight.moment}
          reason={highlight.reason}
          onPress={() => handleRowTap(item)}
        />
      );
    }

    if (highlight?.event?.type === 'trip') {
      return (
        <TripRow
          highlight={highlight}
          onPress={() => handleRowTap(item)}
        />
      );
    }

    // A declared life event: no memories of its own, so nothing to tap -- the same answer
    // `HighlightList.js` gives (see this file's judgment calls).
    return <LifeEventRow event={highlight?.event} />;
  };

  return (
    <View style={[styles.container, style]} testID="same-year-list">
      {/* FR-026, FR-027: each person's own loading, failed and gap part, above the headings it
          explains the absence from. "Died in {year}" goes *beside* what a person has, never
          instead of it, so it is drawn for a person with content too. */}
      {people.map((who) => {
        if (!who.gap.text && !who.gap.diedNote) return null;
        const failed = who.gap.kind === SameYearGapKind.FAILED;
        // The words themselves keep one testID whether or not a retry is wired to them, so a
        // caller reading this person's part never has to know which of the two it got -- the same
        // split `SameYearPhotos.js` keeps between its own `-words-` and `-retry-`.
        const words = who.gap.text ? (
          <Text
            style={styles.gapText}
            numberOfLines={2}
            testID={`same-year-list-words-${who.column}`}
          >
            {who.gap.text}
          </Text>
        ) : null;

        return (
          <View key={`same-year-list-person-${who.column}`} style={styles.gapRow}>
            {!!who.gap.text && (
              failed && typeof onRetryPerson === 'function' ? (
                <TouchableOpacity
                  style={styles.gap}
                  onPress={() => onRetryPerson(who.column)}
                  accessibilityRole="button"
                  accessibilityLabel={[who.name, who.gap.text].filter(Boolean).join(', ')}
                  hitSlop={HIT_SLOP}
                  testID={`same-year-list-retry-${who.column}`}
                >
                  <Avatar src={who.avatar} name={who.name} size={GAP_FACE_SIZE} />
                  {words}
                </TouchableOpacity>
              ) : (
                <View style={styles.gap} testID={`same-year-list-gap-${who.column}`}>
                  <Avatar src={who.avatar} name={who.name} size={GAP_FACE_SIZE} />
                  {words}
                </View>
              )
            )}

            {!!who.gap.diedNote && (
              <Text style={styles.gapNote} testID={`same-year-list-died-${who.column}`}>
                {who.gap.diedNote}
              </Text>
            )}
          </View>
        );
      })}

      {groups.map((group) => (
        <View key={`same-year-list-group-${group.key}`} style={styles.group}>
          <Text style={styles.heading} testID={`same-year-list-heading-${group.key}`}>
            {group.label}
          </Text>

          {group.items.map((item) => {
            const who = whoAt(item.column);

            // FR-014: a group in which this person has memories and no highlight of their own.
            // Tapping it opens their full list *there* -- `listGroups`' own `monthKey`, which is
            // the very group key `personFullList`/`ShowAllList` open at.
            if (item.type === 'count') {
              return (
                <TouchableOpacity
                  key={item.key}
                  style={styles.countRow}
                  onPress={() => onShowAllForPerson?.(item.column, item.monthKey)}
                  accessibilityRole="button"
                  accessibilityLabel={item.text}
                  testID={`same-year-list-count-${item.column}-${item.monthKey}`}
                >
                  <Avatar src={who?.avatar} name={who?.name || ''} size={GAP_FACE_SIZE} />
                  <Text style={styles.countText} numberOfLines={1}>{item.text}</Text>
                </TouchableOpacity>
              );
            }

            return (
              <View
                key={item.key}
                style={styles.item}
                testID={`same-year-list-item-${item.key}`}
              >
                <Owner who={who} testID={`same-year-list-owner-${item.key}`} />
                <View style={styles.itemBody}>{renderRow(item)}</View>
              </View>
            );
          })}
        </View>
      ))}

      {/* FR-016: "<name>: and N more", one per person who has any, in column order. */}
      {offers.map((offer) => (
        <TouchableOpacity
          key={`same-year-list-more-${offer.column}`}
          style={styles.more}
          onPress={() => onShowAllForPerson?.(offer.column)}
          accessibilityRole="button"
          accessibilityLabel={offer.text}
          hitSlop={HIT_SLOP}
          testID={`same-year-list-more-${offer.column}`}
        >
          <Text style={styles.moreText}>{offer.text}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingHorizontal: 16,
  },
  showAll: {
    flex: 1,
    width: '100%',
  },
  group: {
    width: '100%',
  },
  heading: {
    color: HEADING,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 2,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  owner: {
    width: 56,
    alignItems: 'center',
    paddingTop: 12,
  },
  ownerName: {
    color: MUTED,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  itemBody: {
    flex: 1,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  countText: {
    color: LINK,
    fontSize: 14,
    fontWeight: '600',
  },
  gapRow: {
    width: '100%',
    marginTop: 8,
  },
  gap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  gapText: {
    flex: 1,
    color: MUTED,
    fontSize: 13,
    fontStyle: 'italic',
  },
  gapNote: {
    color: MUTED,
    fontSize: 11,
    marginTop: 2,
    marginLeft: GAP_FACE_SIZE + 10,
  },
  more: {
    paddingVertical: 8,
  },
  moreText: {
    color: LINK,
    fontSize: 14,
    fontWeight: '600',
  },
});
