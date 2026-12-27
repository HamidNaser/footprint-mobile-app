/**
 * 036 T014 -- Same year's photo area: the one large photo or video, a row for each shown person,
 * the full-screen viewer and the shown period (FR-008 to FR-011). It sits under T018's header and
 * above T017's list of memories, and it is the part of the year page that "stays while the list
 * below it scrolls" (FR-008) -- which, as in 033, is the containing screen's job (T019), not
 * this file's: there is no scroller of its own here beyond each row's own horizontal one.
 *
 * <p>
 * Its Generations counterpart is `tl/YearMedia.js` (033 T008/T022, as repaired by T013), and this
 * file deliberately follows it: the large tile opens the shared `FullScreenMediaViewer`, a video
 * shows its poster rather than playing inline, and a photo opens full screen alongside every
 * other photo of the same gallery at its own position within it. The differences are all one
 * difference -- <b>Same year has three people where the year page has one</b>:
 * </p>
 * <ul>
 *   <li>there is a row <i>per person</i>, not a single strip, and <b>each row keeps its own
 *   selection</b> (FR-010);</li>
 *   <li>the large photo belongs to <i>somebody</i>, and says whose it is with their face and name
 *   (FR-008, SC-001: "For every photo, map place and listed item, a reader can say whose it is
 *   without tapping");</li>
 *   <li>the full-screen viewer is scoped to <b>one person's photos of the shown period</b> and
 *   may never cross into another person's (FR-011).</li>
 * </ul>
 *
 * <h3>It decides nothing: every rule here is T003/T004's, applied</h3>
 * <p>
 * This component is presentational in exactly the sense `SameYearHeader.js` (T018) and
 * `SameYearYears.js` (T011) are: it reports taps and draws what it is given. Everything it would
 * otherwise have had to decide already exists:
 * </p>
 * <ul>
 *   <li>{@link mediaByColumn} / `personMedia` -- which photos and videos belong to the shown
 *   period, in which order (FR-009). This file never filters or sorts media of its own;</li>
 *   <li>{@link firstLargeColumn} -- FR-010's "At first it MUST be the reader's, or, if the reader
 *   has none or is not chosen, the first chosen person's who has one", including its own rule that
 *   the large place still belongs to somebody when nobody has a photo at all;</li>
 *   <li>{@link selectedMedia} -- which of one person's photos is theirs, its position and how many
 *   there are ("3 of 7");</li>
 *   <li>{@link gapWording} -- the whole of FR-026, so a row that has nothing says <i>why</i> in the
 *   same words a card and the list use;</li>
 *   <li>the transitions themselves are T007's: `stepPhoto` (which applies `stepSelection`, where
 *   the wrap at the ends lives), `selectPhoto` (`selectMedia`) and `focusColumn`
 *   (`focusPerson`). This component calls them and holds no selection of its own.</li>
 * </ul>
 * <p>
 * The one piece of state it does hold is whether the full-screen viewer is open, and which item
 * the reader last moved to inside it -- neither is in `data-model.md`'s "Held while the app is
 * open" table, and neither survives the viewer closing.
 * </p>
 *
 * <h3>"A video opens on its own" (FR-011)</h3>
 * <p>
 * `FullScreenMediaViewer` takes one `mediaType` for the whole list it is given, so a gallery
 * mixing photos and videos cannot be handed to it whole. 033 resolved that in `YearMedia.js`
 * (T022) exactly as FR-011's parenthesis reads: tapping a video opens the viewer with
 * <b>that one video</b> (`media: [current]`, `mediaType: 'video'`, `initialIndex: 0`), so there is
 * nothing to step to; tapping a photo opens it with <i>that person's photos</i> -- the period's
 * items filtered to the non-videos -- at that photo's own position within that filtered list, so a
 * video sitting between two photos cannot throw the starting index off. This file does the same,
 * with the person as the boundary rather than the year.
 * </p>
 * <p>
 * The video is handed over with its own `url` copied to `serverUrl`, which is T013's repair
 * (research R5, FR-032): a lifeline media item carries `url`, and the viewer's `VideoItem` plays
 * `localPath || serverUrl`, so without it a video opened full screen never plays.
 * </p>
 *
 * <h3>Closing the viewer leaves the last viewed photo large (FR-011)</h3>
 * <p>
 * This is the first real consumer of T013's own optional `onIndexChange`. The index the reader
 * last moved to is remembered in a ref -- never state, since it must not re-render the page under
 * an open viewer -- and <i>closing</i> is what applies it, through T007's `selectPhoto`: FR-011
 * says "Closing MUST leave the photo last viewed as the large photo", and applying every swipe as
 * it happened would also work but would change the page behind the viewer for a reader who is
 * merely browsing through and may yet swipe back. A video, opened on its own, has nowhere to move
 * to, so closing one changes nothing.
 * </p>
 *
 * <h3>Judgment calls</h3>
 * <ul>
 *   <li><b>The large area's height is a function of the window, clamped</b>
 *   ({@link sameYearLargeHeight}) -- tasks.md asks for "sized from the window height, between 140
 *   and 220 points, half when a memory is open". A quarter of the window is the fraction chosen:
 *   it lands at the top of that range on a tall phone and near the bottom on a small one, and the
 *   clamp is what makes both ends safe. "Half when a memory is open" is the same halving
 *   `YearMedia.js`'s own `CURRENT_HEIGHT_SMALL` already applies for FR-019 on Generations.
 *   <b>`memoryOpen` is this task's own seam for T025</b>, which is where a memory actually opens;
 *   nothing sets it true yet, and it is accepted now so that T025 adds no size rule of its
 *   own.</li>
 *   <li><b>Each row is a horizontally virtualised `FlatList`</b>, not the `ScrollView`
 *   `YearMedia.js`'s single strip uses: a row here is one person's <i>every</i> photo and video of
 *   the period (FR-009), which is a year's worth rather than a handful of highlights, and three of
 *   those rows are on screen at once. `FlatList` is already this feature's list
 *   (`SameYearYears.js`, `ShowAllList.js`).</li>
 *   <li><b>Tapping a tile in a row selects it</b>, through `selectMedia`, which also makes its
 *   owner the large one -- that function's own documented purpose. FR-010 names the face and the
 *   name as what must do this, and leaving the photos themselves inert while the face beside them
 *   works would be the surprising half of the two; `YearMedia.js`'s own strip already made the
 *   same call for the same reason.</li>
 *   <li><b>The age line is this file's own</b>, and deliberately small. `timelineModel.js`'s
 *   `yearHeaderLine` is the app's existing name-and-age rule, but it returns the <i>whole</i>
 *   line (name, and the relationship after it) and would read "age -3" for a year before the birth
 *   year, which FR-009 forbids outright ("No age MUST show for a year before the birth year"). So
 *   the age is worded here, applying that rule plus the two `yearHeaderLine` already applies: no
 *   age without a known birth year (the backend's own `0` means unknown), and no "age 0" in the
 *   birth year itself. Nothing else about a row's words is invented here -- the gap is
 *   `gapWording`'s, to the letter.</li>
 *   <li><b>A row's memory count is counted for the shown period</b>, not for the year, which is
 *   what the approved prototype shows (`no-photos`, with April picked, counts a person's April
 *   memories while the list below still holds the whole year). It is counted with the same
 *   `groupByMonthWithSometime` the list's own count lines are counted with (FR-014), so the two
 *   can never disagree about the same month.</li>
 *   <li><b>Nothing listening means nothing tappable</b>, as everywhere else in this feature -- but
 *   the controls that are drawn are drawn regardless, since a page wired by T019 always has them.
 *   A press with no handler is a no-op rather than a crash.</li>
 *   <li><b>036 T027: the rows are drawn from `chosen`, the large photo from `shown`.</b> While one
 *   person is shown alone (FR-006's card, FR-017's face beside a listed memory -- one `only`
 *   field), the page around this file collapses to that person and so does the large photo here,
 *   but the <b>rows do not</b>: FR-017 asks for "the other rows dimmed", and a dimmed row is a
 *   drawn row. The two readings of `only` are `sameYearModel.js`'s {@link shownColumns} and
 *   {@link chosenColumns}; this component is given both and must read the right one for each half
 *   of what it draws, which is why `shown` and `chosen` are separate props rather than one list.
 *   A dimmed row keeps everything but its brightness -- its photos, its name, its count and its
 *   taps -- and tapping into one makes <i>that</i> person the one shown alone, so the undimmed row
 *   and the list below can never name two different people.</li>
 *   <li><b>036 T029: Photos | Map, and which set of people the map is given.</b> FR-012 puts the
 *   map "in the large photo's place", so the two are alternatives in the one slot and the choice
 *   sits in the footer beside the period, where the approved `map` state draws it. Two rules this
 *   file owns, and nothing else about the map (`SameYearMap.js` draws it, T028's
 *   {@link mapPlaces} decides what is on it):
 *   <ul>
 *     <li><b>With no places there is no choice at all</b> -- not a greyed <b>Map</b>, not an empty
 *     map (FR-012's last sentence, User Story 5 Scenario 4). The offer is {@link mapHasPlaces}'
 *     own answer, which is {@link mapPlaces}' own answer, so the offer and the map cannot
 *     disagree. If the places go away under an open map -- a month picked that has none -- the
 *     photos come back by the same test, rather than leaving a map on screen with nothing left to
 *     switch away from it.</li>
 *     <li><b>The map is given {@link shownList}, the collapsed set -- never {@link rowList}.</b>
 *     FR-017: "the other rows MUST be dimmed and <i>the map limited to that person</i>". The rows
 *     are the one part of this file drawn from the uncollapsed set, because a dimmed row is still
 *     a drawn row; passing that same list to the map would put a dimmed person's places on it,
 *     which is the one mistake this task could make that FR-017 names outright.</li>
 *   </ul></li>
 * </ul>
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Avatar from '../../Avatar';
import DerivativeImage from '../../media/DerivativeImage';
import { VideoThumbnail } from '../../media/VideoThumbnail';
import { FullScreenMediaViewer } from '../../journal/FullScreenMediaViewer';
import { groupByMonthWithSometime } from '../timelineModel';
import {
  TIMELINE_MAP_TAB_TEXT,
  TIMELINE_PHOTOS_TAB_TEXT,
  TIMELINE_SEE_WHOLE_YEAR_TEXT,
  timelineMonthYearHeadingText,
  timelineRealName,
  timelineShortName,
  timelineWholeOfYearText,
} from '../timelineWording';
import SameYearMap from './SameYearMap';
import {
  SameYearGapKind,
  SameYearStatus,
  ageText,
  captionDateText,
  firstLargeColumn,
  gapWording,
  mapHasPlaces,
  mediaByColumn,
  monthHasSomething,
  pickedMonth,
  selectedMedia,
  yearHasSomething,
} from './sameYearModel';
import { makeStyles } from '../../../theme/makeStyles';
import { useLook } from '../../../theme/LookProvider';
import { useTimelineVariant } from '../TimelineVariant';







const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/** tasks.md: the large photo is "sized from the window height, between 140 and 220 points". */
export const SAME_YEAR_LARGE_MIN_HEIGHT = 140;
export const SAME_YEAR_LARGE_MAX_HEIGHT = 220;

/** The share of the window the large photo takes before the clamp above is applied -- see this
 * file's own judgment calls for why a quarter. */
const LARGE_HEIGHT_FRACTION = 0.25;

/** One tile in a person's own row. Square, the same size `YearMedia.js`'s strip items are, so the
 * two photo strips of the tab are tapped the same way. */
const TILE_SIZE = 56;
const TILE_GAP = 8;
const ROW_FACE_SIZE = 28;
const OWNER_FACE_SIZE = 22;

/**
 * How tall the large photo or video is: a share of the window height, never less than
 * {@link SAME_YEAR_LARGE_MIN_HEIGHT} and never more than {@link SAME_YEAR_LARGE_MAX_HEIGHT}, and
 * half of that while a memory is open (FR-019's own "shrink", as T025 will ask for it).
 *
 * <p>
 * Exported so that a caller laying out around it, and this component's own tests, read the one
 * answer rather than a second copy of the arithmetic. A window height that is not a usable number
 * falls back to the window this app is actually running in -- which is what the component itself
 * passes nothing for.
 * </p>
 *
 * @param {number} [windowHeight] points
 * @param {boolean} [memoryOpen]
 * @returns {number} points
 */
export function sameYearLargeHeight(windowHeight, memoryOpen) {
  const from = Number.isFinite(windowHeight) && windowHeight > 0
    ? windowHeight
    : Dimensions.get('window').height;
  const full = Math.min(
    SAME_YEAR_LARGE_MAX_HEIGHT,
    Math.max(SAME_YEAR_LARGE_MIN_HEIGHT, Math.round(from * LARGE_HEIGHT_FRACTION)),
  );
  return memoryOpen ? Math.round(full / 2) : full;
}

/** A read nobody has started, for a column with no overview entry: loading, never an empty ready
 * one (FR-027, and the same default `useSameYearData` itself applies). */
const LOADING_READ = Object.freeze({ status: SameYearStatus.LOADING, overview: null });

/** The overview's year rows out of either read shape -- `{ years }` or `{ overview: { years } }`.
 * `sameYearModel`'s own copy is private to that module, and `SameYearYears.js` already keeps the
 * same four lines for the same reason. */
function yearRowsOf(read) {
  if (Array.isArray(read?.years)) return read.years;
  if (Array.isArray(read?.overview?.years)) return read.overview.years;
  return [];
}

/** The first of the values that is a real year the backend knows -- its `0` means "unknown", the
 * same sentinel `sameYearModel`'s `knownYear` and `PeopleRail.js` already read that way. */
function firstKnownYear(...values) {
  for (const value of values) {
    if (Number.isInteger(value) && value > 0) return value;
  }
  return null;
}

// 041 T003: `ageText` moved to `sameYearModel.js` and is imported above -- the age segment of a
// row's own line is now a prop a caller may override (`rowAgeTextByColumn`, see `describeRow`
// below), and the default it falls back to must call the very same function a caller building
// that prop itself would, never a second copy kept here.

/** "7 memories", "1 memory", "0 memories" -- a row's own count for the shown period. */
function memoriesText(count) {
  if (!Number.isInteger(count) || count < 0) return '';
  return `${count} ${count === 1 ? 'memory' : 'memories'}`;
}

/**
 * How many memories one person has in the shown period. The whole year is the read's own list;
 * a picked month is that month's group of `groupByMonthWithSometime` -- the same grouping the
 * list's count lines are counted with (FR-014), so a row and a count line can never disagree.
 */
function memoryCount(moments, year, month) {
  const list = Array.isArray(moments) ? moments : [];
  if (month === null) return list.length;
  const group = groupByMonthWithSometime(list, year).find((entry) => entry.key === month);
  return group ? group.items.length : 0;
}

/**
 * Everything one shown person's row draws, decided by `gapWording` and the T004 media functions
 * and by nothing of this file's own.
 */
function describeRow(entry, input) {
  const { column, person } = entry;
  const {
    byColumn, media, overviewByColumn, statusByColumn, year, month, gapPeriod,
    rowAgeTextByColumn, ownerLabelByColumn, wordsByColumn, diedNoteByColumn,
    rowCountTextByColumn,
  } = input;

  const read = (overviewByColumn && overviewByColumn[column]) || LOADING_READ;
  // The overview's own person first -- `data-model.md` makes the overview the source of the birth
  // and death year -- then the column's person, who is the line's own step and is all there is
  // while the overview is still in flight. The same order `SameYearYears.js` reads them in.
  const fromOverview = read.overview?.person || null;
  const data = (byColumn && byColumn[column]) || {};
  const items = Array.isArray(media?.[column]) ? media[column] : [];
  const moments = Array.isArray(data.moments) ? data.moments : [];
  const highlights = Array.isArray(data.highlights) ? data.highlights : [];

  const yearRow = yearRowsOf(read).find((row) => row?.year === year) || null;
  const status = statusByColumn?.[column] || read.status || SameYearStatus.LOADING;
  const count = memoryCount(moments, year, month);

  // "Has something" for the shown period. For a month that is `monthHasSomething`'s own answer,
  // which reads the memories themselves as well as the overview's counts and life events; for the
  // whole year it is the overview's row, or -- for a person whose overview has not landed while
  // their year has -- what the year read itself holds.
  const hasSomething = month === null
    ? (yearHasSomething(yearRow) || moments.length > 0 || highlights.length > 0)
    : monthHasSomething(yearRow, month, moments);

  const gap = gapWording({
    status,
    hasSomething,
    hasPhotos: items.length > 0,
    birthYear: firstKnownYear(fromOverview?.birthYear, person?.birthYear),
    deathYear: firstKnownYear(fromOverview?.deathYear, person?.deathYear),
    year,
    // 036 T023: the period FR-026's sentence names, which is **not** the footer's own phrase --
    // see `gapPeriod` at the call site.
    period: gapPeriod,
  });

  // 036 T030 -- <b>two names, deliberately</b>. `name` is the person's own recorded name and is
  // what an `Avatar` must be given (it takes its initial from the string it is handed, and "You"
  // is nobody's initial). `label` is what a reader is shown and what a screen reader is told:
  // "You" for the reader, their real name for anybody else, as every approved state that names
  // the reader draws it ("You 27 · 7" on the row, "You · 8 Jan · Amman" in the full-screen
  // caption). The overview's own person is read for `isSelf` as well as for the name, in the
  // same order, so a row whose column person has not landed yet is still labelled from whatever
  // has.
  const whose = { isSelf: person?.isSelf ?? fromOverview?.isSelf, name: person?.name || fromOverview?.name || '' };
  const name = timelineRealName(whose);
  const label = timelineShortName(whose);
  // 036 docsync 036-Q1.2: the large photo's own badge is the one place "You" alone is wrong --
  // six approved states (`phone-year.png` among them) draw "You · Nadia" there, but only while
  // there is an actual photo to show; the no-photos badge (`phone-no-photos.png`) stays plain
  // "You". `label` above is untouched: the row caption and the full-screen caption still read
  // the reader's own states correctly as "You" alone.
  const defaultOwnerLabel = whose.isSelf && items.length > 0
    ? [label, name].filter(Boolean).join(' · ')
    : label;
  // 041 T003 (the large photo's label): a caller may hand over this column's own owner-badge
  // text instead -- Same age's own caller, next, is expected to fold the age and the year into
  // it ("You · 30 · 2022"). Checked by key, not by truthiness, so a caller may deliberately
  // override to `''` (FR-005's "—") without that reading as "no override at all". Same year's
  // own caller passes none, so every row keeps today's badge unchanged.
  const ownerLabel = (ownerLabelByColumn && Object.prototype.hasOwnProperty.call(ownerLabelByColumn, column))
    ? ownerLabelByColumn[column]
    : defaultOwnerLabel;

  // 041 T003 (each row's line): the age segment alone, which is as far as this file ever read
  // "the year" on its own -- the memory count beside it is not a year display and stays this
  // file's own (`memoriesText`, in `subtitle` below). Same rule as `ownerLabel` just above: a
  // key present in the map wins, even when its value is `''`.
  const defaultRowAgeText = ageText(firstKnownYear(fromOverview?.birthYear, person?.birthYear), year);
  const rowAgeText = (rowAgeTextByColumn && Object.prototype.hasOwnProperty.call(rowAgeTextByColumn, column))
    ? rowAgeTextByColumn[column]
    : defaultRowAgeText;

  // 041 T008: a column's own words for a no-photo row, and its own died note, in place of this
  // file's internal `gapWording` cascade -- which this caller cannot use as-is, the same reason
  // `rowAgeTextByColumn` exists: `describeRow` is given one shared `year` for every row, and Same
  // age's own per-person year differs by column, so this file's own `gap` (computed above from
  // that one shared `year`, which Same age's own caller leaves `undefined`) can say only
  // "Couldn't load"/"Loading…" correctly -- never the right "Not {N} yet"/"Died in {Y}, at
  // {age}"/"Nothing saved at {N} ({Y})", which only `sameAgeModel.ageGapWording` knows, per
  // column. Same key-presence rule as `rowAgeTextByColumn`/`ownerLabelByColumn`: a column present
  // in the map wins outright, even for `''`; a column absent falls back to this file's own
  // words/diedNote, unchanged -- every 036 caller's own case today.
  const words = (wordsByColumn && Object.prototype.hasOwnProperty.call(wordsByColumn, column))
    ? wordsByColumn[column]
    : (gap.text || gap.noPhotosNote || '');
  const diedNote = (diedNoteByColumn && Object.prototype.hasOwnProperty.call(diedNoteByColumn, column))
    ? diedNoteByColumn[column]
    : gap.diedNote;

  /**
   * The count beside the age on a row's own line -- "7 memories", or nothing at all.
   *
   * <p>
   * It is given only once that person is actually ready, and never for a person who was not born
   * yet. A person still loading, or one whose read failed, has no count to give -- and "0
   * memories" beside "Loading…" is exactly the "drawn as empty" FR-027 forbids. A person who was
   * not born is the sharper case of the same thing: "Nadia · 0 memories · Not born yet" is
   * SC-004's "shown as having done nothing" in so many words, about somebody who did not exist to
   * do anything (036 T023, found by the whole-screen sweep). The approved `not-born` state draws
   * no count beside such a person at all -- `phone.html`'s own `sub()` answers "Not born yet" and
   * nothing else for it, where for every other gap it answers the age and the count.
   * </p>
   * <p>
   * Every <i>other</i> ready person does still say "0 memories", including one who has died: the
   * approved `died` state draws "82 · 0" beside "Died in 2019", and the `no-photos` state draws
   * "0 memories" for a person with nothing that month. Only the not-born step is excepted,
   * because only it is about somebody who was not there.
   * </p>
   * <p>
   * <b>041 T020:</b> a caller may hand this column's own count segment over instead
   * ({@link rowCountTextByColumn}), by the same key-presence rule as `rowAgeTextByColumn` above --
   * so `''` deliberately suppresses it rather than reading as "no override at all". Same age's own
   * caller uses it for exactly one state, "Not {N} yet", whose year it never reads at all
   * (`SameAge.js`'s own `yearForOpenAge`): "0 memories" there is a confident statement about data
   * nobody fetched, and the same shape as the not-born exception just above -- a person who has
   * not reached an age cannot have done anything in it either. Spec Edge Cases says it outright:
   * "An age not yet known for someone must not show a count of 0 or be faded." Same year's own
   * caller passes none, so every row of it keeps today's count unchanged.
   * </p>
   */
  const countText = (rowCountTextByColumn
    && Object.prototype.hasOwnProperty.call(rowCountTextByColumn, column))
    ? rowCountTextByColumn[column]
    : (status === SameYearStatus.READY && gap.kind !== SameYearGapKind.NOT_BORN
      ? memoriesText(count)
      : '');

  return {
    column,
    person,
    name,
    label,
    ownerLabel,
    avatar: person?.avatar ?? fromOverview?.avatar ?? null,
    items,
    gap,
    // FR-010's "Each row MUST keep its own selection", read through T004's own `selectedMedia`,
    // which is where a selection that no longer matches anything falls back to the first item --
    // so a row marks exactly the tile its own ‹ › and its own tapped face would start from.
    selectedKey: selectedMedia(input.selection, column, items).key,
    // The words a row says instead of its photos: the gap's own text, or -- for a person who has
    // memories but nothing photographed -- `gapWording`'s `noPhotosNote`, which is the very
    // string `focusPerson` answers a tap on their face with (T002, FR-026). 041 T008: or a
    // caller's own override -- see `words` above.
    words,
    diedNote,
    subtitle: [rowAgeText, countText].filter(Boolean).join(' · '),
  };
}

/** One tile in a person's own row. */
const RowTile = React.memo(function RowTile({ item, column, index, selected, onPress }) {
  const styles = useStyles();
  return (
    <TouchableOpacity
      style={[styles.tile, selected && styles.tileSelected]}
      onPress={() => onPress?.(column, item.key)}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={item.kind === 'video' ? 'Video' : 'Photo'}
      testID={`same-year-photos-tile-${column}-${index}`}
    >
      {item.kind === 'video' ? (
        <VideoThumbnail
          media={item}
          width={TILE_SIZE}
          height={TILE_SIZE}
          showPlayIcon={false}
        />
      ) : (
        <DerivativeImage media={item} variant="grid" style={styles.tileImage} />
      )}
    </TouchableOpacity>
  );
});

/** What a row says instead of its photos -- the gap's own words ({@link gapWording}), tappable
 * only where a retry is actually wired to them. */
function RowWords({ words, column, onRetry }) {
  const styles = useStyles();
  if (!words) return <View style={styles.rowWords} />;

  const text = (
    <Text
      style={styles.rowWordsText}
      numberOfLines={2}
      testID={`same-year-photos-words-${column}`}
    >
      {words}
    </Text>
  );

  if (typeof onRetry !== 'function') return <View style={styles.rowWords}>{text}</View>;

  return (
    <TouchableOpacity
      style={styles.rowWords}
      onPress={() => onRetry(column)}
      accessibilityRole="button"
      accessibilityLabel={words}
      hitSlop={HIT_SLOP}
      testID={`same-year-photos-retry-${column}`}
    >
      {text}
    </TouchableOpacity>
  );
}

/**
 * Same year's photo area.
 *
 * @param {object} props
 * @param {Array<{column: number, person: object}>} [props.shown] who is on screen, in column
 *   order -- `sameYearModel.shownColumns`' own answer (FR-007). It is what the <b>large photo</b>
 *   is limited to, which while one person is shown alone is that person (FR-017).
 * @param {Array<{column: number, person: object}>} [props.chosen] 036 T027 (FR-017): every
 *   <b>chosen</b> person, in column order -- `sameYearModel.chosenColumns`' own answer, which
 *   `only` does not collapse. It is what the <b>rows</b> are drawn from; omit it and the rows are
 *   drawn from `shown`, which is the same set whenever nobody is shown alone.
 * @param {number|null} [props.only] 036 T027 (FR-017): the one column shown alone, or `null`. The
 *   single row it names is the one that is <i>not</i> dimmed; every other row is.
 * @param {Array<object>|object} [props.byColumn] `useSameYearData().byColumn`.
 * @param {Object<number, object>} [props.overviewByColumn] `useSameYearData().overviewByColumn` --
 *   where the birth and death years and the year's own row come from.
 * @param {Object<number, string>} [props.statusByColumn] one combined status per column.
 * @param {number} [props.year] the open year.
 * @param {number|null} [props.month] the picked month 1-12, or `null` for the whole year.
 * @param {{keys?: object, largeColumn?: number|null}} [props.selection] T007's own selection.
 * @param {boolean} [props.memoryOpen] a memory is open below, so the large photo is half height
 *   (FR-019; T025's seam -- see this file's judgment calls).
 * @param {(moment: object) => object|null} [props.authorOf] forwarded to `personMedia`.
 * @param {(column: number, items: Array<object>, step: number) => void} [props.onStepPhoto]
 *   T007's `stepPhoto` -- the large photo's ‹ ›.
 * @param {(column: number, key: string) => void} [props.onSelectPhoto] T007's `selectPhoto` -- a
 *   tapped tile, and the photo the full-screen viewer was closed on.
 * @param {(column: number, items: Array<object>) => object} [props.onFocusColumn] T007's
 *   `focusColumn` -- a tapped face or name.
 * @param {(shown: Array<object>, media: Object<number, Array<object>>) => void} [props.onReconcile]
 *   fix round 1 (final review, Important): T007's `reconcilePhotos`, called with the shown people
 *   and this component's own `media` whenever either changes -- the one thing that keeps the stored
 *   selection from naming a photo of the period before (FR-010). Optional, so a test or a caller
 *   that drives `selection` itself behaves exactly as before; see the effect below for why the
 *   report comes from here and why it cannot loop.
 * @param {(column: number) => void} [props.onShowOnlyPerson] 036 T027 (FR-017): T007's
 *   `showOnlyPerson`. Called only for a tap landing in a <b>dimmed</b> row while somebody is shown
 *   alone -- see "A dimmed row is still live" in this file's judgment calls.
 * @param {(column: number) => void} [props.onRetryPerson] "Couldn't load · Try again" on a row.
 * @param {() => void} [props.onSeeWholeYear] 036 T022 (FR-023): **See whole year**, beside the
 *   picked month in the footer -- T007's `seeWholeYear`. Drawn only while a month is picked, and
 *   only when this is given. The page's other way back from a month is the picked month's own
 *   heading in `SameYearList.js`, tapped again.
 * @param {Object<number, string>} [props.rowAgeTextByColumn] 041 T003 (FR-005's "each person's
 *   row") -- one column's own age-and-year segment of its row's line, in the caller's own words
 *   (`sameYearModel.ageText`'s own shape, "age 27", or Same age's own "27 · 1993" once that
 *   caller exists). A column present in this object wins outright, even when its value is `''`
 *   (FR-005's "—"); a column absent from it falls back to this file's own `ageText`, unchanged.
 *   The memory count beside it is never part of this -- it is not a year display, and stays this
 *   file's own either way.
 * @param {Object<number, string>} [props.ownerLabelByColumn] 041 T003 (the large photo's label)
 *   -- one column's own owner-badge text, read only for whichever column is the large one right
 *   now. Same key-presence rule as {@link rowAgeTextByColumn}; falls back to this file's own
 *   "You · Nadia" / "You" rule.
 * @param {(item: object) => string|null} [props.captionOf] 041 T003 (the full-screen viewer's
 *   caption) -- replaces this file's own caption builder outright when given a function, for a
 *   caller that must word the date, the place and whose it is together with a year this file
 *   does not have (Same age's own caller, per person). Falls back to this file's own rule, which
 *   drops the open year from the date exactly as the header above it already said it.
 * @param {(person: object) => string|null|undefined} [props.mapYearOf] 041 T003 (each map
 *   place's year) -- forwarded straight through to `SameYearMap.js`'s own `yearOf`, see that
 *   file's doc. This component has no per-person year of its own to build it from.
 * @param {Object<number, string>} [props.wordsByColumn] 041 T008 -- one column's own words for a
 *   row with no photos, in place of this file's own `gapWording` cascade applied to the one
 *   shared `year` prop (which Same age's own caller cannot use -- see `describeRow`'s own
 *   comment). Same key-presence rule as `rowAgeTextByColumn`.
 * @param {Object<number, string>} [props.diedNoteByColumn] 041 T008 -- one column's own "Died in
 *   {year}, at {age}" note, in place of this file's own computed one. Same key-presence rule.
 * @param {string} [props.periodText] 041 T008 -- the footer's own line ("The whole of {year}" /
 *   "{Month} {year}"), in place of this file's own computation from the one shared `year` prop.
 *   Same age has no one shared year to build it from, so its own caller words it and hands it
 *   over outright. Omitted falls back to this file's own computation, unchanged.
 * @param {Object<number, string>} [props.rowCountTextByColumn] 041 T020 -- one column's own count
 *   segment on its row's line, in place of this file's own `memoriesText(count)` rule. Same
 *   key-presence rule as {@link rowAgeTextByColumn}, so `''` suppresses it outright. See
 *   `describeRow`'s own `countText` for what Same age uses it for and why.
 * @param {string} [props.seeWholeText] 041 T020 -- the words on the way back from a picked period
 *   to the whole one, in place of FR-023's own **See whole year**. Same age's own caller passes
 *   "See whole age": its page has no one shared year, so "year" there names a thing the screen
 *   does not have (the same gap `periodText` and `backText` already close for their own lines).
 *   Omitted falls back to {@link TIMELINE_SEE_WHOLE_YEAR_TEXT}, every 036 caller's own case.
 * @param {object} [props.style] merged onto the root view.
 */
export default function SameYearPhotos({
  shown,
  chosen,
  only = null,
  byColumn,
  overviewByColumn,
  statusByColumn,
  year,
  month,
  selection,
  memoryOpen,
  authorOf,
  onStepPhoto,
  onSelectPhoto,
  onFocusColumn,
  onReconcile,
  onShowOnlyPerson,
  onRetryPerson,
  onSeeWholeYear,
  rowAgeTextByColumn,
  ownerLabelByColumn,
  wordsByColumn,
  diedNoteByColumn,
  captionOf: captionOfOverride,
  mapYearOf,
  periodText: periodTextOverride,
  rowCountTextByColumn,
  // 041 T020: FR-023's own words, unless a caller has its own -- see this prop's own doc.
  seeWholeText = TIMELINE_SEE_WHOLE_YEAR_TEXT,
  style,
}) {
  const styles = useStyles();
  const { palette } = useLook();
  const variant = useTimelineVariant();
  // 094 T019: the previous / next chevrons sit on the overlay over the photo. Under New they take
  // the photo colour (`onMedia`): New White's Timeline text is dark ink. Classic: today's colour.
  const arrowColour = variant ? palette.onMedia : palette.timelineText;
  const period = pickedMonth(month);
  /** The footer's own line: "June 2019", or "The whole of 2019" for a year shown whole. 041
   * T008: or a caller's own `periodText` outright -- see that prop's own doc. Same age has no
   * one shared year to build "The whole of {year}" from, so its own caller words this line
   * itself and hands it over, the same additive pattern as `rowAgeTextByColumn`. */
  const periodText = typeof periodTextOverride === 'string'
    ? periodTextOverride
    : (period === null ? timelineWholeOfYearText(year) : timelineMonthYearHeadingText(period, year));
  /**
   * 036 T023 -- the period **FR-026's own sentence** names, which is deliberately not the footer's
   * phrase above.
   *
   * <p>
   * "Nothing saved for <period>" takes the period as a person would say it: "June 2019" for a
   * picked month, and the bare year for a year shown whole. Handing it {@link periodText}
   * produced "Nothing saved for The whole of 2019" -- the footer's own way of offering a whole
   * year, smuggled into a different sentence -- and, worse, disagreed with
   * `SameYearList.js`'s gap for the very same person and the very same year, which passes no
   * period at all and so says "Nothing saved for 2019". The approved prototype words it the bare
   * way (`phone.html`'s own `when()`: `S.month ? MN[S.month]+' '+S.year : ''+S.year`).
   * </p>
   *
   * <p>
   * The year is passed as a <i>number</i>, which `gapWording` words as the year itself -- rather
   * than as `String(year)` here, so that the one rule for "a period with no month in it" stays in
   * `gapWording` and is not copied into this file.
   * </p>
   */
  const gapPeriod = period === null ? year : periodText;

  const shownList = useMemo(
    () => (Array.isArray(shown) ? shown : []).filter(
      (entry) => entry && Number.isInteger(entry.column),
    ),
    [shown],
  );

  /**
   * 036 T027 (FR-017) -- <b>the people this draws a row for: every chosen person, not the people
   * `shownColumns` has collapsed to.</b>
   *
   * <p>
   * This is the one place in the whole feature where `only` is read the second way
   * (`sameYearModel.js`'s {@link chosenColumns}, and `useSameYearPlace.js`'s own judgment call).
   * FR-017 and User Story 6 Scenario 4 are explicit that showing one person <i>dims</i> the other
   * chosen rows -- "the other rows MUST be dimmed" -- and a dimmed row is a drawn row, so rows
   * drawn from {@link shownList} would leave nothing to dim. The approved `one-person` state shows
   * exactly that: three rows, the one person's bright and the other two faded, each still carrying
   * its own photos and its own count.
   * </p>
   * <p>
   * Everything <i>else</i> on the page does collapse, and must: the large photo here, and the list
   * and the map outside this file, are all given {@link shownList} -- FR-017's "list and photos
   * limited to that person".
   * </p>
   * <p>
   * The prop is optional, so a caller that knows nothing of `only` (and every test of this
   * component written before T027) still gets a row per shown person -- which is the same set
   * whenever nobody is shown alone.
   * </p>
   */
  const rowList = useMemo(
    () => {
      const given = (Array.isArray(chosen) ? chosen : []).filter(
        (entry) => entry && Number.isInteger(entry.column),
      );
      return given.length > 0 ? given : shownList;
    },
    [chosen, shownList],
  );

  /** The one row that is <b>not</b> dimmed, or `null` for "none is" -- `only`, read only where it
   * actually names a row this draws, so a stray value dims nobody rather than dimming everybody. */
  const undimmed = Number.isInteger(only) && rowList.some((entry) => entry.column === only)
    ? only
    : null;

  // FR-009's own order, for everybody at once, from T004 -- never recomputed here. Over the *rows*,
  // so that a dimmed row keeps its own photos (FR-017) rather than being drawn empty.
  const media = useMemo(
    () => mediaByColumn({ shown: rowList, byColumn, month: period, authorOf }),
    [rowList, byColumn, period, authorOf],
  );

  /**
   * ⚠ <b>Fix round 1 (final review, Important): the held selection is reported back for
   * reconciling, every time the shown people or the shown period change.</b>
   *
   * <p>
   * `useSameYearPlace`'s `reconcilePhotos` -- and T004's `reconcileSelection` under it -- were
   * fully built and tested and <i>called from nothing</i>, so the stored selection was never made
   * to fit the period on screen. Everything that <i>reads</i> it falls back
   * ({@link selectedMedia}, and `largeColumn` just below), which is why the gap was invisible at
   * every layer on its own; what it cost was the first ‹ or › after a year or month change, which
   * stepped from a key naming a photo of the period before (FR-010).
   * </p>
   * <p>
   * <b>Why the report comes from here rather than the page.</b> `media` is this component's own --
   * {@link mediaByColumn} over {@link rowList}, which is the chosen people (T027's dimmed rows
   * included) and not the page's `shown`. Computing it a second time in `SameYear.js` to call the
   * same reconcile would be two answers to one question, one of which would eventually be the
   * stale one. So the page hands this component the reconcile and this component hands back the
   * two values it already has. `shownList` is passed, not `rowList`: `reconcileSelection` reads
   * the first only for <i>whose photo is large</i> (FR-017 keeps that to the collapsed set) and
   * takes every per-person key from `media`.
   * </p>
   * <p>
   * It cannot loop. `reconcileSelection` answers with the selection it was given, by identity,
   * when nothing needed changing, and the reducer then returns its own state unchanged -- which is
   * `useReducer`'s own bail-out, so no render is scheduled. That contract is what makes an effect
   * keyed on an object rebuilt every render (`byColumn` is) safe here.
   * </p>
   */
  useEffect(() => {
    onReconcile?.(shownList, media);
  }, [onReconcile, shownList, media]);

  const rows = rowList.map((entry) => describeRow(entry, {
    byColumn, media, overviewByColumn, statusByColumn, year, month: period, gapPeriod, selection,
    rowAgeTextByColumn, ownerLabelByColumn, wordsByColumn, diedNoteByColumn,
    rowCountTextByColumn,
  }));

  // FR-010's "At first it MUST be the reader's ...", which is `firstLargeColumn`'s own answer.
  // A held `largeColumn` wins for as long as that person is **shown** -- which since T027 is a
  // narrower test than "`media` has an entry for them": `media` now covers every row, dimmed ones
  // included, and the large photo may never belong to a dimmed person (FR-017 limits the photos to
  // the one shown alone). It is the same test `reconcileSelection` makes, which reads `shown`.
  const shownSet = useMemo(
    () => new Set(shownList.map((entry) => entry.column)),
    [shownList],
  );
  const held = selection?.largeColumn;
  const largeColumn = Number.isInteger(held) && shownSet.has(held) && media[held] !== undefined
    ? held
    : firstLargeColumn(shownList, media);
  const largeRow = rows.find((row) => row.column === largeColumn) || null;

  const current = selectedMedia(selection, largeColumn, largeRow?.items);
  const largeHeight = sameYearLargeHeight(undefined, !!memoryOpen);

  // ------------------------------------------------------------------------------------------
  // 036 T029 -- Photos | Map (FR-012). See this file's judgment calls for both rules below.
  // ------------------------------------------------------------------------------------------

  /**
   * What the map is built from: <b>{@link shownList}</b>, the collapsed set (FR-017's "the map
   * limited to that person"), and the page's own `media`, which {@link mapPlaces} reads by shown
   * column -- so the rows' own wider map cannot leak a dimmed person's place onto it.
   *
   * <p>
   * `byColumn`, `month` and `authorOf` are deliberately not passed: `media` is already
   * {@link mediaByColumn}'s answer for the shown period, and {@link mapPlaces} uses the other
   * three only to build one for a caller that has none. Passing both would be two ways to say the
   * same thing, one of which is ignored.
   * </p>
   */
  const mapInput = useMemo(() => ({ shown: shownList, media }), [shownList, media]);

  /** FR-012: "With no places there MUST be no map to choose." */
  const hasMap = useMemo(() => mapHasPlaces(mapInput), [mapInput]);

  /**
   * <b>036 T030 settled where this lives, and it is here.</b> `data-model.md` lists `tab`
   * (`photos` or `map`) among the page's own state, which would make it `useSameYearPlace`'s; it
   * is this component's `useState` instead, and that is deliberate rather than an oversight.
   *
   * <p>
   * FR-029 names what must survive -- "each side's family line, the person chosen on Generations,
   * the chosen people, the year, month, person shown alone or 'and N more', open memory and
   * scroll position" -- and `tab` is not in that list. The one survival it does owe (a switch to
   * Generations and back, and a Journal round trip) holds anyway, because this whole component
   * stays mounted through both; T029 verified that. What it does <i>not</i> survive is closing
   * the year and opening it again, which resets the choice to Photos -- the same thing
   * Generations' own `YearMedia.js` does with its own local mode, so the two sides of the tab
   * behave alike rather than one of them being special.
   * </p>
   *
   * <p>
   * Moving it into the page state would have been a behaviour change, at the last task of the
   * build, for a row of a table no requirement stands behind. The table moved instead: docsync
   * 036-Q1.1 corrected `data-model.md`'s `tab` row to say it is the photo area's own and resets
   * with the year, per the owner's approval.
   * </p>
   */
  const [mapChosen, setMapChosen] = useState(false);
  /** The choice, with the offer applied: a map that no longer has anything on it is not shown,
   * whatever was last chosen -- a derived value rather than an effect, so there is no render in
   * between where the map is drawn with nothing left to choose it away. */
  const showMap = hasMap && mapChosen;

  // ------------------------------------------------------------------------------------------
  // Full screen (FR-011).
  // ------------------------------------------------------------------------------------------

  const [viewerOpen, setViewerOpen] = useState(false);
  // The item the reader last moved to inside the viewer. A ref, never state: a swipe must not
  // re-render the page behind the open viewer, and nothing outside this file reads it.
  const viewedIndexRef = useRef(null);

  const isVideo = current.item?.kind === 'video';
  // Only this person's photos -- see this file's header for why a video cannot travel with them.
  const photoItems = (largeRow?.items || []).filter((item) => item.kind !== 'video');
  const viewerMedia = isVideo
    ? [{ ...current.item, serverUrl: current.item.url }]
    : photoItems;
  const viewerInitialIndex = isVideo ? 0 : Math.max(photoItems.indexOf(current.item), 0);

  const openViewer = useCallback(() => {
    viewedIndexRef.current = null;
    setViewerOpen(true);
  }, []);

  const closeViewer = useCallback(() => {
    const viewed = viewedIndexRef.current;
    viewedIndexRef.current = null;
    setViewerOpen(false);
    // FR-011: "Closing MUST leave the photo last viewed as the large photo." A video was opened
    // on its own, so there is nowhere it could have moved to.
    if (isVideo || !Number.isInteger(viewed)) return;
    const landed = photoItems[viewed];
    if (!landed || landed.key === current.key) return;
    onSelectPhoto?.(largeColumn, landed.key);
  }, [isVideo, photoItems, current.key, largeColumn, onSelectPhoto]);

  const noteViewerIndex = useCallback((index) => {
    viewedIndexRef.current = index;
  }, []);

  /** FR-011: "with a caption saying whose it is". The memory's own words first, as the prototype's
   * full-screen state shows them, then whose it is, when it was and -- where the item carries one,
   * the same resolved `location` `YearMedia.js`'s own caption reads -- where. Nothing is invented:
   * a part that is not there is simply left out.
   *
   * <p>
   * 041 T003: this is now the <i>fallback</i>, kept exactly as it always was for a caller that
   * passes nothing -- every 036 caller, today. {@link captionOfOverride}, the `captionOf` prop,
   * replaces it outright when given a function: Same age's own caller needs to word the age and
   * each person's own year into this same caption ("You at 30 · 8 Jan 2022", the approved
   * prototype's own words for it), which this file has no `age` or per-person `year` to build.
   * </p>
   */
  const defaultCaptionOf = useCallback((item) => {
    if (!item) return null;
    const whose = [
      // 036 T030: "You" for the reader -- the approved `photo` state's own caption reads
      // "You · 8 Jan · Amman", and without the year, which the page header already carries
      // (`captionDateText`).
      largeRow?.label,
      captionDateText(item.date, item.datePrecision, year),
      item.location?.name,
    ].filter(Boolean).join(' · ');
    return [item.caption, whose].filter(Boolean).join(' · ') || null;
  }, [largeRow?.label, year]);
  const captionOf = typeof captionOfOverride === 'function' ? captionOfOverride : defaultCaptionOf;

  // ------------------------------------------------------------------------------------------

  const stepPhoto = (step) => {
    if (!largeRow || largeRow.items.length === 0) return;
    onStepPhoto?.(largeColumn, largeRow.items, step);
  };

  /**
   * 036 T027 -- <b>a dimmed row is still live</b>, and tapping into one moves who is shown alone.
   *
   * <p>
   * The approved `one-person` state makes every row's own face and every tile a control whether or
   * not that row is dimmed, and a tap in a dimmed row sets that person as the one shown alone
   * (`phone.html`'s own `person`/`photo` actions: `if (S.only) S.only = k`). That is the only
   * reading that stays consistent: FR-010 says a tapped face "MUST make the large photo theirs",
   * and while somebody is shown alone the large photo is <i>theirs</i> -- so a tap that moved the
   * large photo to a dimmed person without moving `only` would leave the page showing one person's
   * list under another person's photo.
   * </p>
   * <p>
   * It is the same `only` field and the same transition either route sets (FR-006's card,
   * FR-017's face in the list), so the **Show all three** control the page already draws is the
   * way back from this one too. With nobody shown alone there is nothing to move, and with no
   * `onShowOnlyPerson` given nothing happens -- the tap is still reported as a focus, exactly as
   * before T027.
   * </p>
   */
  const moveOnlyTo = useCallback((column) => {
    if (undimmed === null || column === undimmed) return;
    onShowOnlyPerson?.(column);
  }, [undimmed, onShowOnlyPerson]);

  const focusRow = useCallback((column, items) => {
    moveOnlyTo(column);
    onFocusColumn?.(column, items);
  }, [moveOnlyTo, onFocusColumn]);

  /** A tapped tile, through the same move. `useCallback` because this is {@link RowTile}'s own
   * `onPress` and that component is `React.memo`'d -- a fresh identity every render would re-render
   * every tile of every row. */
  const selectRowPhoto = useCallback((column, key) => {
    moveOnlyTo(column);
    onSelectPhoto?.(column, key);
  }, [moveOnlyTo, onSelectPhoto]);

  const canStep = current.count > 1;
  // 036 T030: "New Year breakfast · 8 Jan", not "... 8 Jan 2019" -- the approved `year` state's
  // own caption, with the year left to the header above it (`captionDateText`).
  const captionLine = current.item
    ? [current.item.caption, captionDateText(current.item.date, current.item.datePrecision, year)]
      .filter(Boolean).join(' · ')
    : (largeRow?.words || '');

  return (
    <View style={[styles.container, style]} testID="same-year-photos">
      {/* FR-012: "Map MUST take the large photo's place" -- the same slot and the same height,
          so nothing below it moves when the choice changes. The map is given the *shown* people
          (FR-017), the shown photo's own place to mark, and the same tap a tile reports. */}
      {showMap ? (
        <SameYearMap
          {...mapInput}
          height={largeHeight}
          currentColumn={largeColumn}
          currentKey={current.key}
          onSelectPhoto={selectRowPhoto}
          // 041 T003: forwarded straight through to `SameYearMap.js`'s own `yearOf` -- this file
          // has no per-person year of its own to give it, only the one shared `year` prop, so
          // the caller that does (Same age's own, once it exists) hands it over directly rather
          // than through a second prop this file would have to relay by hand.
          yearOf={mapYearOf}
          style={styles.map}
        />
      ) : (
        <View style={[styles.large, { height: largeHeight }]} testID="same-year-photos-large">
          {!!current.item && (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={openViewer}
              style={styles.largeTile}
              accessibilityRole="button"
              accessibilityLabel={`Open full screen, ${largeRow?.label || ''}`}
              testID="same-year-photos-current"
            >
              {isVideo ? (
                <VideoThumbnail
                  media={current.item}
                  width={LARGE_WIDTH}
                  height={largeHeight}
                  showPlayIcon
                />
              ) : (
                <DerivativeImage
                  media={current.item}
                  variant="display"
                  style={{ width: LARGE_WIDTH, height: largeHeight }}
                />
              )}
            </TouchableOpacity>
          )}

          {/* Whose photo this is -- FR-008's "with its owner's face and name", and SC-001. */}
          {!!largeRow && (
            <View style={styles.owner} testID="same-year-photos-owner" pointerEvents="none">
              {/* 036 T030, docsync 036-Q1.2: the face takes the person's own recorded name (its
                  initial comes from that string); the words beside it take `ownerLabel` -- "You ·
                  Nadia" for the reader while there is a photo to show, as the approved `year`
                  state's badge reads, plain "You" or the real name otherwise. */}
              <Avatar src={largeRow.avatar} name={largeRow.name} size={OWNER_FACE_SIZE} />
              <Text style={styles.ownerName} numberOfLines={1}>{largeRow.ownerLabel}</Text>
            </View>
          )}

          {canStep && (
            <>
              <TouchableOpacity
                style={[styles.arrow, styles.arrowLeft]}
                onPress={() => stepPhoto(-1)}
                accessibilityRole="button"
                accessibilityLabel="Previous photo"
                hitSlop={HIT_SLOP}
                testID="same-year-photos-previous"
              >
                <Ionicons name="chevron-back" size={20} color={arrowColour} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.arrow, styles.arrowRight]}
                onPress={() => stepPhoto(1)}
                accessibilityRole="button"
                accessibilityLabel="Next photo"
                hitSlop={HIT_SLOP}
                testID="same-year-photos-next"
              >
                <Ionicons name="chevron-forward" size={20} color={arrowColour} />
              </TouchableOpacity>
            </>
          )}

          <View style={styles.largeFooter} pointerEvents="none">
            {!!captionLine && (
              <Text style={styles.caption} numberOfLines={2} testID="same-year-photos-caption">
                {captionLine}
              </Text>
            )}
            {current.count > 0 && (
              <Text style={styles.position} testID="same-year-photos-position">
                {`${current.index + 1} of ${current.count}`}
              </Text>
            )}
          </View>
        </View>
      )}

      {rows.map((row) => (
        <View
          key={`same-year-photos-row-${row.column}`}
          // 036 T027 (FR-017): "the other rows MUST be dimmed" -- dimmed, and nothing else: the
          // row keeps its place, its photos, its name and its count. The amount is the one this
          // app already dims a face that is not chosen by (`PeopleRail.js`'s own `ringDimmed`),
          // which is the approved prototype's own `.dim` as well.
          style={[styles.row, undimmed !== null && row.column !== undimmed && styles.rowDimmed]}
          testID={`same-year-photos-row-${row.column}`}
        >
          {/* FR-010: "Tapping a face or name in a row MUST make the large photo theirs, or say
              why they have none." One control, because the two are one tap. T027 adds the second
              half for a dimmed row: it also becomes the person shown alone (`focusRow`). */}
          <TouchableOpacity
            style={styles.rowWho}
            onPress={() => focusRow(row.column, row.items)}
            accessibilityRole="button"
            accessibilityLabel={[row.label, row.subtitle, row.words].filter(Boolean).join(', ')}
            // T027: the dimming is the only thing that says which person is being shown alone,
            // and an opacity says nothing to a screen reader. Said exactly while somebody *is*
            // shown alone, so an undimmed page announces no selection at all rather than three
            // unselected rows. `selected` is the same word `PeopleRail.js` uses for its own
            // chosen faces, which is the nearest thing this app already has.
            accessibilityState={
              undimmed === null ? undefined : { selected: row.column === undimmed }
            }
            testID={`same-year-photos-face-${row.column}`}
          >
            <Avatar src={row.avatar} name={row.name} size={ROW_FACE_SIZE} />
            <View style={styles.rowWhoWords}>
              <Text style={styles.rowName} numberOfLines={1}>{row.label}</Text>
              {!!row.subtitle && (
                <Text style={styles.rowSubtitle} numberOfLines={1}>{row.subtitle}</Text>
              )}
            </View>
          </TouchableOpacity>

          {/* FR-005, FR-026, docsync 036-Q1.5: "Died in {year}" goes *beside* what a person has,
              never instead of it -- including beside a row that has memories but no photos, whose
              words are the no-photos note and would otherwise swallow it. Right after the name,
              as the approved `died-dated` state draws it, never after the thumbnails -- and, for
              the same reason, before the no-photos note too: no approved picture shows that
              combination, but "right after the name" reads as one rule for the row, not one for
              a row with photos and a different one without. */}
          {!!row.diedNote && (
            <Text
              style={styles.rowNote}
              numberOfLines={1}
              testID={`same-year-photos-died-${row.column}`}
            >
              {row.diedNote}
            </Text>
          )}

          {row.items.length > 0 ? (
            <FlatList
              horizontal
              data={row.items}
              keyExtractor={(item) => item.key}
              showsHorizontalScrollIndicator={false}
              style={styles.strip}
              testID={`same-year-photos-strip-${row.column}`}
              getItemLayout={(_, index) => ({
                length: TILE_SIZE + TILE_GAP,
                offset: (TILE_SIZE + TILE_GAP) * index,
                index,
              })}
              renderItem={({ item, index }) => (
                <RowTile
                  item={item}
                  column={row.column}
                  index={index}
                  selected={item.key === row.selectedKey}
                  onPress={selectRowPhoto}
                />
              )}
            />
          ) : (
            // "Couldn't load · Try again" is one phrase (FR-026), so the words themselves are the
            // retry. With nothing listening they stay a plain `Text`: a `Touchable` wired to
            // nothing swallows the touch and offers a control that does nothing, which is the
            // trap `SameYearYears.js` documents for its own failed card.
            <RowWords
              words={row.words}
              column={row.column}
              onRetry={row.gap.kind === SameYearGapKind.FAILED ? onRetryPerson : null}
            />
          )}
        </View>
      ))}

      <View style={styles.footer}>
        <Text style={styles.period} testID="same-year-photos-period">{periodText}</Text>

        {/* 036 T022 (FR-023): "**See whole year**, or tapping the picked month's heading again,
            MUST restore the whole year." It belongs on this line and not on one of its own --
            the approved `month` state puts it immediately beside "June 2019", which is the
            period it undoes, and this footer was already the row that period sits in.

            It is drawn only while a month is actually picked (there is nothing to restore from a
            whole year), and only when somebody is listening -- "nothing listening means nothing
            tappable", the same rule this file's own retry words and `SameYearHeader.js`'s year
            follow. The move itself is T007's `seeWholeYear`; nothing is decided here. */}
        {period !== null && typeof onSeeWholeYear === 'function' && (
          <TouchableOpacity
            style={styles.seeWholeYear}
            onPress={() => onSeeWholeYear()}
            accessibilityRole="button"
            accessibilityLabel={seeWholeText}
            hitSlop={HIT_SLOP}
            testID="same-year-see-whole-year"
          >
            <Text style={styles.seeWholeYearText}>{seeWholeText}</Text>
          </TouchableOpacity>
        )}

        {/* 036 T029 (FR-008's "Photos | Map", FR-012): drawn only where there is a map to
            choose, which is `mapHasPlaces`' own answer and so can never offer an empty one
            (User Story 5, Scenario 4). The approved `map` state puts it at the right-hand end
            of this very line, beside the period. */}
        {hasMap && variant && variant.MediaTabs && (
          <variant.MediaTabs
            tabs={[
              { id: 'photos', label: TIMELINE_PHOTOS_TAB_TEXT },
              { id: 'map', label: TIMELINE_MAP_TAB_TEXT },
            ]}
            activeId={showMap ? 'map' : 'photos'}
            onChange={(id) => setMapChosen(id === 'map')}
            testID="same-year-photos-tabs"
          />
        )}
        {hasMap && !(variant && variant.MediaTabs) && (
          <View style={styles.tabs} testID="same-year-photos-tabs">
            {[
              [false, TIMELINE_PHOTOS_TAB_TEXT, 'same-year-photos-tab-photos'],
              [true, TIMELINE_MAP_TAB_TEXT, 'same-year-photos-tab-map'],
            ].map(([wantsMap, text, testID]) => (
              <TouchableOpacity
                key={testID}
                style={[styles.tab, showMap === wantsMap && styles.tabOn]}
                onPress={() => setMapChosen(wantsMap)}
                accessibilityRole="button"
                accessibilityLabel={text}
                accessibilityState={{ selected: showMap === wantsMap }}
                testID={testID}
              >
                <Text style={[styles.tabText, showMap === wantsMap && styles.tabTextOn]}>
                  {text}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      <FullScreenMediaViewer
        visible={viewerOpen}
        media={viewerMedia}
        initialIndex={viewerInitialIndex}
        mediaType={isVideo ? 'video' : 'photo'}
        onClose={closeViewer}
        onIndexChange={noteViewerIndex}
        captionOf={captionOf}
      />
    </View>
  );
}

const LARGE_WIDTH = Dimensions.get('window').width - 32;

const useStyles = makeStyles((p) => ({
  container: {
    width: '100%',
  },
  large: {
    width: LARGE_WIDTH,
    alignSelf: 'center',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: p.timelineMedia,
    justifyContent: 'flex-end',
  },
  // `StyleSheet.absoluteFill`, never `absoluteFillObject`: React Native 0.86 removed the latter,
  // and spreading `undefined` silently drops `position: 'absolute'` -- which
  // `src/__tests__/noRemovedStyleSheetApis.test.js` guards the whole source tree against.
  largeTile: {
    ...StyleSheet.absoluteFill,
  },
  owner: {
    position: 'absolute',
    left: 10,
    top: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 10,
    paddingLeft: 3,
    paddingVertical: 3,
    borderRadius: 14,
    backgroundColor: p.timelineScrim,
    maxWidth: '80%',
  },
  ownerName: {
    color: p.onMedia,
    fontSize: 13,
    fontWeight: '700',
  },
  arrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: p.overlay,
  },
  arrowLeft: {
    left: 8,
  },
  arrowRight: {
    right: 8,
  },
  largeFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  caption: {
    flex: 1,
    color: p.onMedia,
    fontSize: 13,
    fontWeight: '600',
  },
  position: {
    color: p.onMedia,
    fontSize: 11,
    fontWeight: '700',
    overflow: 'hidden',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: p.timelineScrim,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  // T027 (FR-017): the one row that is not the person shown alone. `PeopleRail.js` dims a face
  // that is not chosen by exactly this much, and says the same thing about it -- "dimmed, not
  // removed, and still tappable" -- which is what the approved `one-person` state draws too.
  rowDimmed: {
    opacity: 0.35,
  },
  rowWho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: 104,
  },
  rowWhoWords: {
    flex: 1,
  },
  rowName: {
    color: p.timelineText,
    fontSize: 13,
    fontWeight: '700',
  },
  rowSubtitle: {
    color: p.timelineMuted,
    fontSize: 11,
  },
  strip: {
    flex: 1,
  },
  rowWords: {
    flex: 1,
    minHeight: TILE_SIZE,
    justifyContent: 'center',
  },
  rowWordsText: {
    color: p.timelineMuted,
    fontSize: 12,
    fontStyle: 'italic',
  },
  rowNote: {
    color: p.timelineMuted,
    fontSize: 11,
  },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: 8,
    overflow: 'hidden',
    marginRight: TILE_GAP,
    borderWidth: 2,
    borderColor: p.transparent,
    backgroundColor: p.timelineSurface,
  },
  tileSelected: {
    borderColor: p.primary,
  },
  tileImage: {
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.timelineLine,
  },
  period: {
    color: p.timelineMuted,
    fontSize: 13,
  },
  // T029: the map takes the large photo's own place, so it is centred in the same width.
  map: {
    width: LARGE_WIDTH,
    alignSelf: 'center',
  },
  // T022: beside the period it undoes, as the approved `month` state places it.
  seeWholeYear: {
    paddingVertical: 2,
  },
  seeWholeYearText: {
    color: p.primaryText,
    fontSize: 13,
    fontWeight: '600',
  },
  // T029: one segmented control at the right-hand end of the footer, as the approved `map` state
  // draws it -- `marginLeft: 'auto'` is the prototype's own `.seg` rule, so the period stays left
  // whether or not **See whole year** is between them.
  tabs: {
    flexDirection: 'row',
    marginLeft: 'auto',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.timelineLine,
    borderRadius: 8,
    overflow: 'hidden',
  },
  tab: {
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  tabOn: {
    backgroundColor: p.primary,
  },
  tabText: {
    color: p.timelineMuted,
    fontSize: 12,
  },
  tabTextOn: {
    color: p.onMedia,
    fontWeight: '700',
  },
}));
