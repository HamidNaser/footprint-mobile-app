/**
 * 041 T014 (FR-013): the dropped-person notice -- "A relative with no birth year saved MUST NOT
 * be shown; one line MUST name them and say why; their face MUST be faded; ages and counts MUST
 * come only from the people shown."
 *
 * <p>
 * `sameAgeModel.js`'s `isDropped`/`droppedNotices` (041 T005) already state <i>who</i> is dropped
 * and <i>what</i> their line says ("Grandpa · Yusuf isn't shown: no birth year saved", quoted
 * exactly by spec's own acceptance scenario); Tasks 7-13 already keep a dropped person out of
 * every age, card and count (`sameAgeModel.agePeople`/`sameAgeRows.agePeople`, both filtering on
 * a resolved birth year) and already give the age page's own photo row the right words
 * (`SameAge.js`'s own `droppedTextByColumn`, T012). <b>This file writes no new rule</b> -- it is
 * the presentational glue three places were still missing:
 * </p>
 * <ol>
 *   <li>{@link default SameAgeNotices} -- the line itself, drawn once, reused wherever a caller
 *   mounts it (today: the list of ages, right under the face row -- the approved prototype's own
 *   `phone-ages-gaps.png`/`phone-no-birth-year.png` place it there). The age page needs the same
 *   words too (FR-013 names both screens), but it already has a place built for exactly this kind
 *   of line -- `SameYearList.js`'s own per-person gap part, the one every other honest-state
 *   wording (loading, failed, not-yet, died, nothing-saved) already goes through. So the age page
 *   is given the same text a second, independent way: `SameAge.js`'s own `gapByColumn` now folds
 *   `droppedNotices`' text in for a dropped column too (see that file's own header for the fix),
 *   rather than this component being mounted a second time and drawing the words twice over.</li>
 *   <li>{@link chosenForRail} -- `PeopleRail`'s own `chosen` prop, with a dropped column forced
 *   to `false` so it is never ticked and never counts as "the one person left chosen" (FR-003's
 *   own floor, read through the shared, dropped-unaware `isLastChosenPerson`/`toggleChosen` in
 *   `sameYearModel.js`). This is a display-only view; the real `chosen` state
 *   (`useSameYearPlace`) is never written to.</li>
 *   <li>{@link droppedFaceMask} -- "their face MUST be faded", fed to `PeopleRail`'s own
 *   `alwaysDimmed` prop (041 T014 fix round 1). <b>`chosenForRail` alone does not satisfy this</b>:
 *   `PeopleRail`'s "the rest are dimmed" rule is `anyChosen && !isChosen`, relative to whoever
 *   <i>else</i> is chosen, so it only fades a dropped column while somebody else on the row is
 *   genuinely chosen. Tap off every other face one at a time (ordinary, FR-003-permitted taps --
 *   {@link canChooseFace} only refuses a tap on the dropped column itself) and the real `chosen`
 *   state can settle with <i>only</i> the dropped column `true` (the shared `toggleChosen`/
 *   `isLastChosenPerson` do not know about droppedness, so it counts as valid "company" for the
 *   "at least one stays selected" floor); `chosenForRail` then forces that one `true` to `false`
 *   too, `anyChosen` goes `false`, and <i>nothing</i> is dimmed any more -- the dropped face
 *   renders at full strength, indistinguishable from any other unchosen one, exactly while the
 *   screen says there is nothing here. `droppedFaceMask` is the fix: a column named in it is
 *   dimmed <i>unconditionally</i>, independent of `anyChosen`/`isChosen` altogether, so a dropped
 *   face cannot be undimmed by anything that happens to the rest of the row.</li>
 *   <li>{@link canChooseFace} -- "not choosable in the row": the one check `SameAge.js`'s own
 *   face tap handler applies before it ever reaches `useSameYearPlace.toggleColumn`, the same
 *   "nothing listening means nothing tappable" convention this feature already keeps for a
 *   loading or failed card (`sameAgeRows.SameAgeRow`'s own `onTap`) and a declared life event's
 *   row (`SameYearList.js`).</li>
 * </ol>
 * <p>
 * <b>Why this is one file, not four:</b> every piece answers the one question --
 * {@link isDropped} applied at the one place each of them needs it -- and a reader of `SameAge.js`
 * should be able to find "everything Same age does differently for a dropped person" in a single
 * import, the same reason `sameAgeRows.js` is one file rather than a card half and a page half.
 * </p>
 *
 * <h3>T015 (FR-014): {@link ReaderNotice} -- the reader's own "no birth year" message</h3>
 * <p>
 * A relative with no birth year is <i>dropped</i> ({@link isDropped} excludes the reader by
 * construction, and `sameAgeModel.js`'s own header says so in as many words: "a reader with no
 * birth year gets {@link readerState}'s own message instead, never the 'isn't shown' line"). Until
 * this task that left the reader's own case with no notice at all -- `sameAgeModel.agePeople`/
 * `sameAgeRows.agePeople` both quietly drop a column whose birth year cannot be resolved, reader
 * included, so a reader with none simply saw their own column vanish from every age and count with
 * nothing said about why. {@link ReaderNotice} is the fix: one small component, reading
 * `sameAgeModel.readerState`'s own three-way answer (Task 5, already correct and tested; nothing
 * about that function changes here), and saying the right thing for each:
 * </p>
 * <ul>
 *   <li>{@link SameAgeReaderState.NEEDS_BIRTH_YEAR} -- "Same age needs your birth year", with the
 *   "Add your birth year" offer, which calls the caller's own `onAddBirthYear`
 *   (`SameAge.js`/`TimelineScreen.js` wire that to
 *   `navigation.navigate('Profile', { edit: 'birthDate' })`, research R8).</li>
 *   <li>{@link SameAgeReaderState.FAILED} -- "Couldn't load · Try again", <i>never</i> the ask
 *   (R1: the two are not interchangeable -- a reader whose profile cannot be read, with no node
 *   year either, is told the read failed, not invited to add something that may already be
 *   there).</li>
 *   <li>{@link SameAgeReaderState.OK}/{@link SameAgeReaderState.LOADING} -- nothing: either Same
 *   age already works for the reader, or it is not yet known whether it does, and the fail-safe
 *   default for "not sure yet" is to say nothing rather than guess (the same direction
 *   `combineStatus` always takes).</li>
 * </ul>
 * <p>
 * Exported separately from the default {@link SameAgeNotices}, rather than folded into its own
 * `columns` handling, because `SameAge.js` mounts it in two different places with two different
 * neighbours: on the list of ages, beside the dropped-relative notice (so both render under the one
 * `same-age-notices` container the default export already draws); on the age page, <i>alone</i> --
 * that page already says a dropped relative's own words a different way (`wordsByColumn`/
 * `gapByColumn`, T012/T014's own fix), so mounting the default export there too would draw the very
 * same dropped-person line a second time, right beside the first. Giving the age page the bare
 * {@link ReaderNotice} instead says the reader's own thing once, and says nothing a second time
 * about anybody else's.
 * </p>
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Avatar from '../../Avatar';
import {
  TIMELINE_ADD_BIRTH_YEAR_TEXT,
  TIMELINE_SAME_AGE_LOAD_ERROR_TEXT,
  TIMELINE_SAME_AGE_NEEDS_BIRTH_YEAR_TEXT,
} from '../timelineWording';
import { SameAgeReaderState, droppedNotices, isDropped } from './sameAgeModel';
import { makeStyles } from '../../../theme/makeStyles';
import { useTimelineVariant } from '../TimelineVariant';


const FACE_SIZE = 24;

// 041 T019 (FR-019): the same hit-slop every other small text link in this feature already
// carries (`SameAge.js`'s own `HIT_SLOP`, `SameYearPhotos.js`'s own, `PeopleRail.js`'s own) --
// "Add your birth year" is a bare `TouchableOpacity` around a 13pt `Text` with no padding of its
// own, and this is the one place in Same age's own screens that convention had been left out.
const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * Whether the face in this column may be chosen at all -- `false` only for a dropped relative
 * (FR-013); an empty column (nobody standing there yet) and anybody with a resolvable birth year
 * both read as choosable, so a caller can apply this to every tap without a separate "is there
 * even a person here" check of its own.
 *
 * @param {Array<object|null>} columns `useSameYearData().columns`.
 * @param {number} column the column a tap named.
 */
export function canChooseFace(columns, column) {
  const person = Array.isArray(columns) ? columns[column] : null;
  return !isDropped(person || null);
}

/**
 * `chosen`, with every dropped column forced to `false` -- the array `PeopleRail` is actually
 * given for its own `chosen` prop, in place of the raw state. The real `chosen` (`place.chosen`)
 * is read here and never written: this is a display-only view, built fresh on every call, so a
 * dropped column can never "use up" the one slot FR-003's "at least one stays selected" protects
 * -- the real state keeps whatever it already held for that column, this is only what `PeopleRail`
 * is shown.
 *
 * @param {Array<boolean>} chosen `useSameYearPlace().chosen`.
 * @param {Array<object|null>} columns `useSameYearData().columns`, the same length.
 * @returns {Array<boolean>} as long as `columns` (never `chosen`, which may be the shorter of the
 *   two the instant a window changes -- `useSameYearPlace.js`'s own header: "`columns` comes back
 *   a render behind").
 */
export function chosenForRail(chosen, columns) {
  const cols = Array.isArray(columns) ? columns : [];
  const base = Array.isArray(chosen) ? chosen : [];
  return cols.map((person, column) => !isDropped(person || null) && base[column] === true);
}

/**
 * One boolean per column, `true` exactly where the person is dropped -- fed to `PeopleRail`'s own
 * `alwaysDimmed` prop (041 T014 fix round 1) so that column's face is dimmed <i>unconditionally</i>,
 * never merely while somebody else on the row happens to be chosen. See this file's own header
 * for the reachable state ({@link chosenForRail} alone does not cover) this exists to close.
 *
 * @param {Array<object|null>} columns `useSameYearData().columns`.
 * @returns {Array<boolean>} as long as `columns`.
 */
export function droppedFaceMask(columns) {
  const cols = Array.isArray(columns) ? columns : [];
  return cols.map((person) => isDropped(person || null));
}

/** 094 T017 (FR-016): a notice's own container -- today's row, and under a variant that carries
 * `noticeStyle` (the New slot) that style on top. No variant, or none for notices, is today's. */
function useNoticeRowStyle(styles) {
  const noticeStyle = useTimelineVariant()?.noticeStyle;
  return noticeStyle ? [styles.row, noticeStyle] : styles.row;
}

/** One dropped person's own line: a plain face (never faded itself -- the fading FR-013 asks for
 * is the face <i>row</i>'s, {@link chosenForRail}'s job, not this one; every other gap part in
 * this feature -- loading, failed, not-yet, died -- draws its own face at full strength too, so a
 * dropped notice drawing a dim one would be the odd state out) and the words
 * {@link droppedNotices} already worked out. */
function NoticeRow({ notice }) {
  const styles = useStyles();
  const rowStyle = useNoticeRowStyle(styles);
  return (
    <View style={rowStyle} testID={`same-age-notice-${notice.column}`}>
      <Avatar src={notice.person?.avatar ?? null} name={notice.person?.name || ''} size={FACE_SIZE} />
      <Text style={styles.text} testID={`same-age-notice-text-${notice.column}`}>
        {notice.text}
      </Text>
    </View>
  );
}

/** T015 (FR-014, R1): the reader's own state -> {text, offer}, or `null` for the two states that
 * say nothing ({@link SameAgeReaderState.OK} -- Same age already works -- and
 * {@link SameAgeReaderState.LOADING}, the fail-safe "not sure yet" default). `offer` is the "Add
 * your birth year" text, present only for {@link SameAgeReaderState.NEEDS_BIRTH_YEAR}: the failed
 * read is never offered that button (R1's own "never the ask"), because there may already be a
 * birth year saved that simply could not be read just now. */
function readerNoticeWording(state) {
  if (state === SameAgeReaderState.NEEDS_BIRTH_YEAR) {
    return { text: TIMELINE_SAME_AGE_NEEDS_BIRTH_YEAR_TEXT, offer: TIMELINE_ADD_BIRTH_YEAR_TEXT };
  }
  if (state === SameAgeReaderState.FAILED) {
    return { text: TIMELINE_SAME_AGE_LOAD_ERROR_TEXT, offer: null };
  }
  return null;
}

/**
 * T015 (FR-014): the reader's own "no birth year" message -- see this file's own header for why
 * this is its own export rather than folded into {@link SameAgeNotices}'s `columns` handling.
 * Draws nothing at all for {@link SameAgeReaderState.OK}/{@link SameAgeReaderState.LOADING} (the
 * common case, and the "not sure yet" default).
 *
 * @param {object} props
 * @param {string} [props.state] `sameAgeModel.readerState`'s own answer
 *   ({@link SameAgeReaderState}).
 * @param {() => void} [props.onAddBirthYear] R8: opens the reader's own Profile edit form at the
 *   birth date (`navigation.navigate('Profile', { edit: 'birthDate' })`) -- never called for
 *   {@link SameAgeReaderState.FAILED}, which offers no button at all.
 */
export function ReaderNotice({ state, onAddBirthYear }) {
  const styles = useStyles();
  const rowStyle = useNoticeRowStyle(styles);
  const notice = readerNoticeWording(state);
  if (!notice) return null;

  return (
    <View style={rowStyle} testID="same-age-reader-notice">
      <Text style={styles.text} testID="same-age-reader-notice-text">{notice.text}</Text>
      {!!notice.offer && (
        <TouchableOpacity
          onPress={onAddBirthYear}
          accessibilityRole="button"
          accessibilityLabel={notice.offer}
          hitSlop={HIT_SLOP}
          testID="same-age-add-birth-year"
        >
          <Text style={styles.offer}>{notice.offer}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/**
 * FR-013's whole notice, for however many relatives in `columns` are dropped -- nothing drawn at
 * all when there are none, the common case. Deliberately not scoped to `chosen`: a dropped
 * person's line names them whether or not they happen to be among the columns currently chosen
 * (there is nothing to choose, per {@link canChooseFace}), the same way the approved prototype's
 * `phone-ages-gaps.png` keeps Yusuf's own line up regardless of who else is picked.
 *
 * <p>
 * T015 (FR-014): now also draws the reader's own {@link ReaderNotice}, under the same dropped
 * relatives -- so the list of ages, which is where `SameAge.js` already mounts this component,
 * carries both kinds of notice in the one container rather than two separate ones. See this file's
 * own header for why the age page is instead given the bare {@link ReaderNotice}.
 * </p>
 *
 * @param {object} props
 * @param {Array<object|null>} [props.columns] `useSameYearData().columns`.
 * @param {string} [props.readerState] T015: `sameAgeModel.readerState`'s own answer, for
 *   {@link ReaderNotice}.
 * @param {() => void} [props.onAddBirthYear] T015: {@link ReaderNotice}'s own offer.
 */
export default function SameAgeNotices({ columns, readerState, onAddBirthYear }) {
  const notices = droppedNotices(columns);
  const readerNotice = readerNoticeWording(readerState);
  if (notices.length === 0 && !readerNotice) return null;

  return (
    <View testID="same-age-notices">
      {notices.map((notice) => (
        <NoticeRow key={`same-age-notice-${notice.column}`} notice={notice} />
      ))}
      <ReaderNotice state={readerState} onAddBirthYear={onAddBirthYear} />
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  text: {
    flex: 1,
    color: p.timelineMuted,
    fontSize: 13,
  },
  // T015 (FR-014): "Add your birth year" -- the one notice in this file with an offer attached.
  offer: {
    color: p.primaryText,
    fontSize: 13,
    fontWeight: '600',
  },
}));
