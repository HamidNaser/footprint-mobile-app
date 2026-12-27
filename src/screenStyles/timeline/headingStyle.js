/**
 * 094 T012 (FR-010, FR-023; brief "Headings"): the New Timeline's list heading ("Travel to a year",
 * "Travel to an age"), the variant's `headingStyle`.
 *
 * The frame's HeadingRow type (10.5px, 700, capitals, letter spacing .16em) in `te.text`, which the
 * New palette carries as `timelineHeading`; 40 high (HeadingRow's row height, by line height so
 * one line sits in its middle), 8 below, inset 4 from the list's edge (the list is padded
 * `YEAR_LIST_SIDE_PADDING`), as FaceRow's "Whose story" heading (T009).
 *
 * Built from the palette in force with `makeStyles`, so it is one cached object per palette: call
 * it inside `PaletteOverride`. A new cover colour gives a new palette, so a new style.
 */
import { makeStyles } from '../../theme/makeStyles';
import { YEAR_LIST_SIDE_PADDING } from '../../components/timeline/YearCard';

const HEADING_SIZE = 10.5;

const useStyles = makeStyles((p) => ({
  heading: {
    color: p.timelineHeading,
    fontSize: HEADING_SIZE,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: HEADING_SIZE * 0.16,
    lineHeight: 40,
    paddingHorizontal: YEAR_LIST_SIDE_PADDING + 4,
    marginBottom: 8,
  },
}));

export function useNewTimelineHeadingStyle() {
  return useStyles().heading;
}

export default useNewTimelineHeadingStyle;
