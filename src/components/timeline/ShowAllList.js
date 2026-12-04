/**
 * 033 T010: `ShowAllList` -- Show all's read part (FR-016): "Back to highlights" first, the
 * "<name> · all N memories" heading, then every visible memory of the year grouped into month
 * headings from January, with a last "Sometime in &lt;year&gt;" group for anything known only to
 * the year. The grouping itself is `groupByMonthWithSometime` (`timelineModel.js`, T003) --
 * nothing here re-sorts or re-groups what that function already decided.
 *
 * <p>
 * <b>Display only, and read only.</b> This task's own brief draws the same boundary
 * `HighlightList.js` (T009) draws for the highlights list: the owner's "Hidden trips" section
 * (Task 19, FR-016's hidden-trips half) and star/Hide/the "hidden from highlights" badge on an
 * individual row (Task 17) are not built here. Both are later work on this same file -- see
 * `tasks.md`'s T014/T017/T019, each of which names `ShowAllList.js` as a file it extends.
 * </p>
 *
 * <p>
 * <b>The photo area staying on top, with the caption hidden</b> (the other half of FR-16) is not
 * this component's job either: it is a layout decision between `YearMedia` and this list, owned
 * by the screen that composes them (`TimelineScreen.js`, T011), the same boundary `YearMedia.js`
 * draws for FR-007's own "stays in view while the list below it scrolls".
 * </p>
 *
 * <h3>Judgment call: one flat, virtualised `FlatList`, never a `SectionList`</h3>
 * <p>
 * This repo already has exactly this choice on record, for the same reason: `JournalScreen.js`'s
 * own calendar list is deliberately "One flat list, never a `SectionList`" because a row's own
 * controls need to scroll it into view by index, and only a `FlatList` has `scrollToIndex` at
 * all -- a `SectionList` has none. Task 14 (FR-019) gives a memory row here the very same need
 * ("the opened row is scrolled into view"), so this file follows that same precedent rather than
 * reaching for `SectionList`'s native section headers: each month's heading is flattened into the
 * same row array as the memories under it, as one more row with its own stable key, so Task 14 is
 * free to add `ref`/`scrollToIndex` later without first having to undo a `SectionList`.
 * </p>
 *
 * <h3>Judgment call: rows reuse `MomentRow` unmodified, with `reason={null}`</h3>
 * <p>
 * Reading the web's own `ShowAllList.jsx` (`029` T018/T040, read with `git show
 * origin/main:...`, never edited) settles what "every visible memory" actually is: `view=all`'s
 * own `moments` array -- ordinary memories, already flattened out of any trip they belong to --
 * never the `kind`/`event`/`tripMembers` highlight-wrapper shape `HighlightList.js` dispatches on.
 * So each one renders through this app's own `MomentRow` (T009) directly, the same component
 * `HighlightList.js` uses for a moment highlight, called with `reason={null}` exactly as the web's
 * row does ("Show all" names no reason a memory was picked -- it was not picked, it is simply
 * there). Neither `TripRow` nor `LifeEventRow` has a place here: the web's own `ShowAllList.jsx`
 * never imports either, and nothing in `detail.moments` carries their shape. A trip's own row
 * appears in Show all only once hidden (Task 19's "Hidden trips" section, a different list this
 * task does not build), and a declared life event has no media and is not part of `view=all`'s
 * `moments` stream at all.
 * </p>
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import MomentRow from './MomentRow';
import { groupByMonthWithSometime } from './timelineModel';
import { TIMELINE_BACK_TO_HIGHLIGHTS_TEXT, timelineAllMemoriesHeadingText } from './timelineWording';

/** `groupByMonthWithSometime`'s own `{ key, label, items }` groups, flattened into one row per
 * month heading and one row per memory under it -- see this file's own header for why a flat
 * `FlatList` is used rather than a `SectionList`. Each row carries a stable `rowKey`: a memory's
 * own `entryId` where it has one, the group's key plus its position in that group otherwise (a
 * memory with no `entryId` yet, e.g. one still syncing, is never expected in practice but must
 * still render rather than collide on key). */
function rowsFromGroups(groups) {
  const rows = [];
  for (const group of groups) {
    rows.push({ type: 'heading', rowKey: `heading-${group.key}`, label: group.label });
    group.items.forEach((moment, index) => {
      rows.push({
        type: 'moment',
        rowKey: moment?.entryId || `${group.key}-${index}`,
        moment,
      });
    });
  }
  return rows;
}

function renderRow({ item }) {
  if (item.type === 'heading') {
    return (
      <Text style={styles.monthHeading} testID={item.rowKey}>
        {item.label}
      </Text>
    );
  }
  return <MomentRow moment={item.moment} reason={null} />;
}

/**
 * Show all's read part (FR-016).
 *
 * @param {object} props
 * @param {{name: string}} [props.person] whose year this is -- only `.name` is read, the same
 *   shape `YearHeader.js`'s own `person` prop takes.
 * @param {number} props.year the open year, for "Sometime in &lt;year&gt;".
 * @param {Array<object>} [props.moments] every memory of the year the viewer may see -- the
 *   server's own `view=all` `moments` array (`contracts/server-calls.md`), each shaped the way
 *   `groupByMonthWithSometime`/`MomentRow` already expect (`date`, `datePrecision`, `entryId`,
 *   ...). Absent is tolerated the same way an empty array is.
 * @param {() => void} [props.onBack] "Back to highlights".
 */
export default function ShowAllList({ person, year, moments, onBack }) {
  const list = moments || [];
  const rows = useMemo(() => rowsFromGroups(groupByMonthWithSometime(list, year)), [list, year]);
  const heading = timelineAllMemoriesHeadingText(person?.name, list.length);

  return (
    <View style={styles.container} testID="show-all-list">
      <TouchableOpacity
        style={styles.back}
        onPress={onBack}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={TIMELINE_BACK_TO_HIGHLIGHTS_TEXT}
        testID="show-all-back"
      >
        <Text style={styles.backText}>{TIMELINE_BACK_TO_HIGHLIGHTS_TEXT}</Text>
      </TouchableOpacity>

      {!!heading && (
        <Text style={styles.heading} testID="show-all-heading">
          {heading}
        </Text>
      )}

      <FlatList
        data={rows}
        keyExtractor={(row) => row.rowKey}
        renderItem={renderRow}
        contentContainerStyle={styles.rows}
        showsVerticalScrollIndicator={false}
        testID="show-all-rows"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flex: 1,
  },
  back: {
    paddingVertical: 8,
  },
  backText: {
    color: '#4361ee',
    fontSize: 14,
    fontWeight: '600',
  },
  heading: {
    color: '#E8EEF7',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 8,
  },
  rows: {
    paddingBottom: 100,
  },
  monthHeading: {
    color: '#8AA0BC',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 4,
  },
});
