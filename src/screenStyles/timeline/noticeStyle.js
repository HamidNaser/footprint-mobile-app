/**
 * 094 T017 (FR-016; brief "Written/unavailable slot"): the New Timeline's Same age notices, the
 * variant's `noticeStyle`.
 *
 * The New slot: the empty-slot fill (`timelineSurface` in the New palette) with a 1px line
 * (`timelineLine`), corners 8, min height 44, padding 0 12. It is laid over today's notice row, so
 * the words and the "Add your birth year" action are unchanged; the margins keep the slot inside
 * the list's side padding.
 *
 * Built from the palette in force with `makeStyles`, so it is one cached object per palette: call
 * it inside `PaletteOverride`, as `useNewTimelineHeadingStyle`.
 */
import { makeStyles } from '../../theme/makeStyles';
import { YEAR_LIST_SIDE_PADDING } from '../../components/timeline/YearCard';

const useStyles = makeStyles((p) => ({
  notice: {
    backgroundColor: p.timelineSurface,
    borderWidth: 1,
    borderColor: p.timelineLine,
    borderRadius: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 0,
    marginHorizontal: YEAR_LIST_SIDE_PADDING,
    marginVertical: 4,
  },
}));

export function useNewTimelineNoticeStyle() {
  return useStyles().notice;
}

export default useNewTimelineNoticeStyle;
