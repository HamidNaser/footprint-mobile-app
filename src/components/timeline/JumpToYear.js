/**
 * 033 T024: "Jump to a year" (FR-005) -- the bottom sheet that opens from the year in
 * `YearHeader.js` (tapping it fires `onTapYear`, wired by `TimelineScreen.js` to open this),
 * listing every listed year grouped by decade with its own memory count, and letting the person
 * jump straight to one. Prototype state `jump` (`phone-jump.png`): a sheet sliding up over the
 * year page, decades newest first ("2010s", "2000s", "1980s"), each a row of year tiles
 * (newest first too) with the count printed under the year, the open year picked out.
 *
 * <p>
 * <b>Grouping is `timelineModel.groupByDecade` (T003), not re-derived here.</b> It already
 * buckets newest-decade-first with each decade's own rows newest-year-first, which is exactly
 * the prototype's own order -- there is only one place in this app that decides what "grouped
 * by decade" means.
 * </p>
 *
 * <p>
 * <b>Presentational, the same discipline `SaveAudienceSheet.js` (013 T028) already set for a
 * sheet in this app.</b> A plain RN `Modal` (`transparent`, `animationType="slide"`), closed by
 * the backdrop, the grab handle, or Android's back button (`onRequestClose`) -- all three call
 * `onDismiss` and nothing else. Picking a year calls `onSelectYear(year)` and nothing else; this
 * component does not also call `onDismiss` on a pick, so the caller (`TimelineScreen.js`) is the
 * one place that decides both "what does jumping to a year mean" (the same reset cascade
 * `openYear` already runs for the years list and the previous/next arrows) and "close the sheet
 * once it has" -- a caller that forgets to close it on a pick fails loudly (the sheet stays
 * open) rather than this component silently doing half the job.
 * </p>
 *
 * <p>
 * <b>Judgment call: `years`, the same already-filtered `{year, momentCount, ...}` rows
 * `YearList.js`/`TimelineScreen.js` already compute, not a second, counts-only shape.</b>
 * `groupByDecade` only ever needs a row's own `.year` and carries every other field through
 * untouched, so this component is hand the same rows already filtered to "has at least one
 * memory" (FR-003) rather than a parallel list invented just for this sheet. A row's count is
 * read defensively (`Number.isInteger(row.momentCount)`) and omitted -- never shown as `0` or
 * `undefined` -- for a row that somehow carries none.
 * </p>
 *
 * @param {object} props
 * @param {boolean} props.visible
 * @param {Array<{year: number, momentCount?: number}>} props.years every listed year (FR-003:
 *   a year with nothing in it is never listed, so never passed in here either).
 * @param {number} [props.currentYear] the open year, picked out in the grid.
 * @param {(year: number) => void} props.onSelectYear a year tile was tapped.
 * @param {() => void} props.onDismiss the backdrop, the grab handle, or the hardware back
 *   button -- nothing picked, nothing saved.
 */
import React from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { groupByDecade } from './timelineModel';
import { TIMELINE_JUMP_TO_A_YEAR_TEXT } from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';

export default function JumpToYear({ visible, years, currentYear, onSelectYear, onDismiss }) {
  const styles = useStyles();
  // Closed means nothing of it exists -- not a hidden `Modal` still holding its subtree, the
  // same discipline `SaveAudienceSheet.js` already follows.
  if (!visible) return null;

  const decades = groupByDecade(years);

  return (
    <Modal
      testID="jump-to-year-modal"
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onDismiss}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          testID="jump-to-year-backdrop"
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.backdrop}
          onPress={onDismiss}
        />

        <View testID="jump-to-year-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']}>
            <TouchableOpacity
              testID="jump-to-year-handle"
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={styles.handleRow}
              onPress={onDismiss}
            >
              <View style={styles.handle} />
            </TouchableOpacity>

            <Text style={styles.title}>{TIMELINE_JUMP_TO_A_YEAR_TEXT}</Text>

            <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
              {decades.map(({ decade, rows }) => (
                <View key={decade} testID={`jump-to-year-decade-${decade}`}>
                  <Text style={styles.decadeLabel}>{decade}s</Text>
                  <View style={styles.grid}>
                    {rows.map((row) => {
                      const isCurrent = row.year === currentYear;
                      const count = Number.isInteger(row.momentCount) ? row.momentCount : null;
                      const memoryWord = count === 1 ? 'memory' : 'memories';
                      return (
                        <TouchableOpacity
                          key={row.year}
                          testID={`jump-to-year-${row.year}`}
                          accessibilityRole="button"
                          accessibilityLabel={
                            count != null ? `${row.year}, ${count} ${memoryWord}` : String(row.year)
                          }
                          accessibilityState={{ selected: isCurrent }}
                          style={[styles.yearTile, isCurrent && styles.yearTileCurrent]}
                          onPress={() => onSelectYear?.(row.year)}
                        >
                          <Text style={[styles.yearText, isCurrent && styles.yearTextCurrent]}>
                            {row.year}
                          </Text>
                          {count != null && (
                            <Text style={[styles.countText, isCurrent && styles.yearTextCurrent]}>
                              {count}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ))}
            </ScrollView>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((p) => ({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: p.overlay,
  },
  sheet: {
    backgroundColor: p.timelineSheet,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '75%',
    paddingHorizontal: 18,
  },
  handleRow: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: p.timelineHandle,
  },
  title: {
    color: p.timelineText,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 12,
  },
  scroll: {
    maxHeight: '100%',
  },
  decadeLabel: {
    color: p.timelineMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 8,
    marginTop: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 4,
  },
  yearTile: {
    minWidth: 92,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: p.timelinePanel,
    alignItems: 'center',
  },
  yearTileCurrent: {
    backgroundColor: p.primary,
  },
  yearText: {
    color: p.timelineText,
    fontSize: 16,
    fontWeight: '700',
  },
  yearTextCurrent: {
    color: p.onPrimary,
  },
  countText: {
    color: p.timelineMuted,
    fontSize: 11,
    marginTop: 2,
  },
}));
