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
 *   <li>{@link chosenForRail} -- "their face MUST be faded": `PeopleRail`'s own "the rest are
 *   dimmed" rule (`anyChosen && !isChosen`) already <i>looks</i> like fading, but it only ever
 *   fires for a column that is not chosen, and nothing before this task stopped a dropped column
 *   from being chosen (FR-003's own "all chosen at first" sets every column, including a dropped
 *   one, to `true`). This reshapes the <i>display</i> `chosen` array `PeopleRail` is given --
 *   never the real `chosen` state (`useSameYearPlace` still holds that, untouched) -- so a dropped
 *   column reads as `isChosen: false` to that component and is dimmed by its own existing rule
 *   whenever anyone else on the row is chosen, which FR-003's "at least one stays selected" floor
 *   keeps true for every column that can actually hold the choice.</li>
 *   <li>{@link canChooseFace} -- "not choosable in the row": the one check `SameAge.js`'s own
 *   face tap handler applies before it ever reaches `useSameYearPlace.toggleColumn`, the same
 *   "nothing listening means nothing tappable" convention this feature already keeps for a
 *   loading or failed card (`sameAgeRows.SameAgeRow`'s own `onTap`) and a declared life event's
 *   row (`SameYearList.js`).</li>
 * </ol>
 * <p>
 * <b>Why this is one file, not three:</b> all three pieces answer the one question --
 * {@link isDropped} applied at the one place each of them needs it -- and a reader of `SameAge.js`
 * should be able to find "everything Same age does differently for a dropped person" in a single
 * import, the same reason `sameAgeRows.js` is one file rather than a card half and a page half.
 * </p>
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Avatar from '../../Avatar';
import { droppedNotices, isDropped } from './sameAgeModel';

const MUTED = '#8AA0BC';
const FACE_SIZE = 24;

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

/** One dropped person's own line: a plain face (never faded itself -- the fading FR-013 asks for
 * is the face <i>row</i>'s, {@link chosenForRail}'s job, not this one; every other gap part in
 * this feature -- loading, failed, not-yet, died -- draws its own face at full strength too, so a
 * dropped notice drawing a dim one would be the odd state out) and the words
 * {@link droppedNotices} already worked out. */
function NoticeRow({ notice }) {
  return (
    <View style={styles.row} testID={`same-age-notice-${notice.column}`}>
      <Avatar src={notice.person?.avatar ?? null} name={notice.person?.name || ''} size={FACE_SIZE} />
      <Text style={styles.text} testID={`same-age-notice-text-${notice.column}`}>
        {notice.text}
      </Text>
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
 * @param {object} props
 * @param {Array<object|null>} [props.columns] `useSameYearData().columns`.
 */
export default function SameAgeNotices({ columns }) {
  const notices = droppedNotices(columns);
  if (notices.length === 0) return null;

  return (
    <View testID="same-age-notices">
      {notices.map((notice) => (
        <NoticeRow key={`same-age-notice-${notice.column}`} notice={notice} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  text: {
    flex: 1,
    color: MUTED,
    fontSize: 13,
  },
});
