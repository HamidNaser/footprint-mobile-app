/**
 * 033 T007: the year page's own header (FR-004) -- the way back to the list of years, the
 * previous/next arrows that move between the years that actually have memories (FR-005's
 * arrows; the sideways swipe and "Jump to a year" grid are elsewhere -- `TimelineScreen`, T011,
 * and `JumpToYear.js`, T024), the open year shown exactly once, and the person's name/age/
 * relationship line.
 *
 * <p>
 * <b>The header line itself is `timelineModel.yearHeaderLine`'s job, not this file's.</b> This
 * component only calls it and draws what comes back -- the age-omission rules (birth year
 * unknown, or `year` the birth year itself) and the relative-only relationship live in exactly
 * one place, which this component's own tests pin by comparing against `yearHeaderLine`'s real
 * output rather than against a second, hand-written copy of its rules.
 * </p>
 *
 * <p>
 * <b>Judgment call: `listedYears`, not the overview's own year rows.</b> `tasks.md` names the
 * arrows' job as moving between *listed* years, i.e. the ones `GET /lifeline[/{personId}]`
 * actually returns (FR-003: a year with nothing in it is never listed, so the arrow must not
 * stop on one) -- but it does not fix this component's exact prop shape, and there is no
 * established "pass the whole DTO down" convention elsewhere in this app to follow instead
 * (`JournalDateBar`, the closest sibling, takes a already-computed `hasPrevious`/`hasNext`
 * rather than the period list itself). A plain array of year numbers is the smallest shape that
 * lets this component find the correct *next listed year* on its own (never merely `year + 1`)
 * while staying decoupled from the overview response's exact field names -- the caller (future
 * `TimelineScreen`, T011) is one `.map(row => row.year)` away from either shape change on the
 * server. `onPrevYear`/`onNextYear` are handed the landed-on year, not a direction, so the
 * caller never has to re-derive it.
 * </p>
 *
 * <p>
 * <b>Icon names are deliberately not shared between the two controls.</b> The back-to-years
 * control draws `arrow-back`; previous/next draw `chevron-back`/`chevron-forward`.
 * `JournalDateBar`'s own comment already warns that two controls answering to the same icon
 * name is how a test (or a screen reader) presses the wrong one and reports success -- the same
 * risk exists here between "back" and "previous", so they are named apart.
 * </p>
 *
 * <p>
 * <b>"Jump to a year" is not built here -- `JumpToYear.js` (T024) is.</b> `onTapYear`, given,
 * makes the year number itself tappable; omitted, the year is a plain, non-tappable `Text` --
 * the same "nothing listening -> nothing tappable" rule `CalendarListHeading`'s month heading
 * already follows. `TimelineScreen.js` is the one place that wires `onTapYear` to opening
 * `JumpToYear`'s sheet and `onSelectYear` back to the same navigation `onPrevYear`/`onNextYear`
 * already use -- this component itself still knows nothing of the picker, same as before T024.
 * </p>
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { yearHeaderLine } from './timelineModel';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

/** The listed year immediately below/above `year`, or `null` when there is none -- `year` is
 * not itself required to be in `listedYears` (defensive: both arrows are simply disabled then,
 * same as at either real end, rather than this throwing or guessing a neighbour).
 *
 * Exported (033 T025, FR-005) so the sideways swipe in `TimelineScreen.js` moves to the same
 * "next listed year" this component's own arrows already use -- one neighbour-finding rule, not
 * a second one re-derived for the swipe. */
export function neighboursOf(year, listedYears) {
  const sorted = [...new Set((listedYears || []).filter((y) => Number.isInteger(y)))].sort((a, b) => a - b);
  const index = sorted.indexOf(year);
  if (index === -1) return { previousYear: null, nextYear: null };
  return {
    previousYear: index > 0 ? sorted[index - 1] : null,
    nextYear: index < sorted.length - 1 ? sorted[index + 1] : null,
  };
}

export default function YearHeader({ person, year, listedYears, onBack, onPrevYear, onNextYear, onTapYear }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { previousYear, nextYear } = neighboursOf(year, listedYears);
  const headerLine = yearHeaderLine(person, year);

  const YearControl = onTapYear ? TouchableOpacity : View;
  const yearControlProps = onTapYear
    ? {
        onPress: () => onTapYear(year),
        accessibilityRole: 'button',
        accessibilityLabel: `Jump to a year, currently ${year}`,
      }
    : {};

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <TouchableOpacity
          testID="year-header-back"
          style={styles.sideControl}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to years"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="arrow-back" size={20} color={palette.timelineText} />
        </TouchableOpacity>

        <View style={styles.yearRow}>
          <TouchableOpacity
            testID="year-header-previous"
            style={styles.arrow}
            onPress={() => previousYear != null && onPrevYear?.(previousYear)}
            disabled={previousYear == null}
            accessibilityRole="button"
            accessibilityLabel="Previous year"
            accessibilityState={{ disabled: previousYear == null }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="chevron-back" size={20} color={previousYear == null ? palette.timelineDisabled : palette.timelineMuted} />
          </TouchableOpacity>

          <YearControl testID="year-header-year" style={styles.yearTextWrap} {...yearControlProps}>
            <Text style={styles.year}>{String(year)}</Text>
          </YearControl>

          <TouchableOpacity
            testID="year-header-next"
            style={styles.arrow}
            onPress={() => nextYear != null && onNextYear?.(nextYear)}
            disabled={nextYear == null}
            accessibilityRole="button"
            accessibilityLabel="Next year"
            accessibilityState={{ disabled: nextYear == null }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="chevron-forward" size={20} color={nextYear == null ? palette.timelineDisabled : palette.timelineMuted} />
          </TouchableOpacity>
        </View>

        {/* Balances the back control so the year stays centred; carries no control of its own. */}
        <View style={styles.sideControl} />
      </View>

      {!!headerLine && <Text style={styles.headerLine}>{headerLine}</Text>}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  sideControl: {
    width: 36,
    alignItems: 'center',
    padding: 4,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  arrow: {
    padding: 6,
  },
  yearTextWrap: {
    minWidth: 64,
    alignItems: 'center',
  },
  year: {
    color: p.timelineText,
    fontSize: 22,
    fontWeight: '700',
  },
  headerLine: {
    marginTop: 4,
    color: p.timelineMuted,
    fontSize: 14,
  },
}));
