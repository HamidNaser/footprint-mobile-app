/**
 * 036 T012 fix round 1 -- the handful of styles the Timeline draws identically on both of its
 * sides, kept in one place so the two cannot drift apart.
 *
 * <p>
 * There is exactly one of them today: the small uppercase heading above a list of years
 * ("TRAVEL TO A YEAR", {@link TIMELINE_TRAVEL_TO_A_YEAR_TEXT}), which `TimelineScreen.js` draws
 * above Generations' `YearList` and `sameYear/SameYear.js` draws above its own `SameYearYears`.
 * It was written out twice, verbatim, in both files -- the same drift risk T009's own review
 * closed by exporting `YEAR_LIST_SIDE_PADDING` from `YearCard.js` rather than letting `YearList.js`
 * keep a second copy of the number. A padding or colour change made in one copy and not the other
 * would leave the two sides of one tab visibly different, with nothing failing.
 * </p>
 * <p>
 * This is only for styles drawn by <b>more than one</b> file. A style belonging to one component
 * stays in that component's own `StyleSheet`, where it can be read beside the thing it styles --
 * this module is not a theme and should not grow into one.
 * </p>
 * <p>
 * 059: the heading's colour follows the look, so the style is built from the palette
 * (`useTravelHeadingStyle()` inside a component) rather than exported as a fixed object.
 * </p>
 */

import { makeStyles } from '../../theme/makeStyles';
import { useTimelineVariant } from './TimelineVariant';

const useStyles = makeStyles((p) => ({
  travelHeading: {
    color: p.timelineMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: 18,
    marginTop: 14,
    marginBottom: 4,
  },
}));

/** The heading above a list of years, on either side of the tab, in the colours of the current look.
 * 094 T010 (FR-010, FR-023): the Timeline variant's `headingStyle` when it supplies one (New);
 * today's style otherwise (Classic). Both hooks are always called, so the order never changes. */
export function useTravelHeadingStyle() {
  const today = useStyles().travelHeading;
  const variant = useTimelineVariant();
  return variant?.headingStyle || today;
}

export default { useTravelHeadingStyle };
