/**
 * 036 T009 -- one place on a list of years, and the year circle beside the row. The one look
 * both lists wear (FR-034, research R15): "Each year on Generations MUST have three places of
 * one size, the size of a Same year card. Pictures fill them from the left and never grow; a
 * place with no picture MUST show an empty box. The first place MUST carry the person's face
 * mark and the year's memory count, also when the year has no picture. Year circles, picture
 * sizes and empty boxes MUST look the same on Generations and Same year, in several circle
 * colours as pictured."
 *
 * <p>
 * <b>Why this is a file of its own, and not part of `YearList.js`.</b> Two lists draw it:
 * `YearList.js` (Generations) puts three of them on a row, one per place; Same year's own list
 * of years (T011) puts one on a row per chosen person. The rule the owner settled is that the
 * two must be indistinguishable -- same circle, same picture size, same empty box -- and the
 * only way two files stay identical is for them not to be two files. Everything that decides
 * the look lives here: {@link YEAR_CARD_WIDTH}/{@link YEAR_CARD_HEIGHT}, the circle palette,
 * and the empty box.
 * </p>
 *
 * <h3>Presentational, deliberately</h3>
 * <p>
 * This component decides nothing. It is handed a media item or nothing, a face mark or nothing,
 * a count or nothing, and -- for an empty box -- optional words and an optional action. It never
 * asks why a place is empty: the caller does that. On Same year that caller is
 * `sameYearModel.gapWording` (T003), whose `kind` says which of "Not born yet", "Died in
 * {year}", "Couldn't load · Try again" or an empty box with no words at all a place should carry
 * (FR-026); on Generations there is only ever the empty box. Putting that decision here would
 * have meant this file knowing about birth years, death years and load statuses, and the two
 * lists disagreeing the first time one of them was changed.
 * </p>
 *
 * <h3>One size, measured once</h3>
 * <p>
 * "Never grow" is the whole point: a year with one picture must look like a year with three,
 * and a Same year row with one chosen person must look like a row with three. A place whose
 * width came from `flex: 1` -- which is what 033's `YearList.js` did -- grows to fill whatever
 * room is left, so one picture would stretch across the row. So the size is a number, worked
 * out once from the window width for the fullest row there can be (a circle and three places),
 * and every card on both lists takes it.
 * </p>
 *
 * <h3>Circle colours by position, not by year</h3>
 * <p>
 * The circles run through a small palette down the list -- the first row's colour, the second's,
 * and so on, repeating once the palette runs out, exactly as the approved prototype shows
 * (`phone-v2-generations.png`, `phone-v2-years.png`). By <i>position</i>, newest first, never by
 * the year's own value: the same list must look the same whichever years happen to be in it, and
 * a year's colour carries no meaning for anyone to read into. The colours themselves are this
 * app's, built the way `Avatar.js` builds its own fallback colours (a hue, fixed saturation and
 * lightness) rather than lifted from the prototype's HTML, which settles content and arrangement
 * and never styling.
 * </p>
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';

import Avatar from '../Avatar';
import DerivativeImage from '../media/DerivativeImage';
import { makeStyles } from '../../theme/makeStyles';

/** Places on one Generations row (FR-034's "three places of one size"). */
export const YEAR_PLACES_PER_ROW = 3;

/** The year circle beside a row, and the gap between everything on it. Shared with `YearList`
 * so the size below is worked out from the same numbers the row is actually laid out with. */
export const YEAR_CIRCLE_SIZE = 56;
export const YEAR_ROW_GAP = 8;
/** The list padding, each side -- the room a list of years leaves at the screen's edges.
 * Exported, and the list that owns that padding sets `paddingHorizontal` from it
 * (`YearList.js`'s `styles.list`, and Same year's own list of years in T011), because the card
 * width below is measured from it: two numbers that must agree, kept as one. Were the list to
 * change its padding on its own, every card would be the wrong width and nothing would say so. */
export const YEAR_LIST_SIDE_PADDING = 16;

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/** The one card size, for every card on both lists: whatever is left of the widest row -- the
 * circle, three places and the gaps between them -- shared three ways. `Math.max` is a floor for
 * a window narrower than anything that ships, so a card can never be measured at zero or less. */
export const YEAR_CARD_WIDTH = Math.max(
  56,
  Math.floor(
    (SCREEN_WIDTH - YEAR_LIST_SIDE_PADDING * 2 - YEAR_CIRCLE_SIZE
      - YEAR_ROW_GAP * YEAR_PLACES_PER_ROW)
      / YEAR_PLACES_PER_ROW,
  ),
);
/** Landscape, as the prototype's places are -- a picture of a year, not a square thumbnail. */
export const YEAR_CARD_HEIGHT = Math.round(YEAR_CARD_WIDTH * 0.72);

/**
 * 041 T004/T007 fix round 1 (code review): the small badge a card wears with its own year on it
 * (content or gap card alike) -- `sameYear/SameYearYears.js`'s own `cardYear`/`cardYearText`
 * (T004, FR-005) and `sameAge/SameAgeAges.js`'s own identically-named pair (T007, FR-003/FR-005)
 * drew the exact same look as two separate literal style blocks until this fix, which is exactly
 * the "two copies that could silently drift apart" risk this file's own header warns against for
 * everything else it owns ("the only way two files stay identical is for them not to be two
 * files"). The two callers' *logic* for what year (if any) a badge carries is deliberately not
 * merged here and should not be -- `SameYearYears.js`'s own `cardOf` feeds `sameYearModel.gapWording`
 * the row's shared year directly, where `SameAgeAges.js`'s own `sameAge/sameAgeRows.js` resolves
 * each person's own year first and feeds `sameAgeModel.ageGapWording` that instead (see that
 * file's own header for why: reading an age as if it were a calendar year would misread every row
 * as "Not born yet", which FR-015 forbids). Only the two badges' shared *look* moves here.
 * Plain objects, not run through `StyleSheet.create` here -- each caller already has its own
 * `StyleSheet.create` call, and nesting a plain object inside one (as this file's other callers
 * already do with `YEAR_CARD_WIDTH` etc.) is how React Native expects a shared value to be reused.
 */
export const yearCardBadgeStyle = (palette) => ({
  position: 'absolute',
  right: 5,
  top: 5,
  minWidth: 18,
  alignItems: 'center',
  justifyContent: 'center',
  paddingHorizontal: 5,
  paddingVertical: 1,
  borderRadius: 7,
  backgroundColor: palette.timelineScrim,
});
export const yearCardBadgeTextStyle = (palette) => ({
  color: palette.onMedia,
  fontSize: 11,
  fontWeight: '700',
});

const FACE_MARK_SIZE = 22;






/** The circle hues, in order down the list. Written as hues rather than as flat hex values
 * because that is how this app already makes a set of distinguishable colours (`Avatar.js`);
 * the saturation and lightness are fixed so every circle has the same weight against the
 * Timeline's dark background and white year text reads on all of them. */
const YEAR_CIRCLE_HUES = [4, 36, 152, 222, 278];
const CIRCLE_SATURATION = '48%';
const CIRCLE_LIGHTNESS = '58%';

export const YEAR_CIRCLE_COLORS = Object.freeze(
  YEAR_CIRCLE_HUES.map((hue) => `hsl(${hue}, ${CIRCLE_SATURATION}, ${CIRCLE_LIGHTNESS})`),
);

/**
 * The colour of the circle at `position` in the list, newest first, repeating once the palette
 * runs out. Tolerant of anything a caller might hand it -- an absent index, a negative one, a
 * non-integer -- because a circle with no colour at all is a far worse failure than a circle
 * whose colour repeats one row early.
 *
 * @param {number} position 0 for the newest row
 * @returns {string} a colour for `backgroundColor`
 */
export function yearCircleColor(position) {
  const n = YEAR_CIRCLE_COLORS.length;
  const index = Number.isFinite(position) ? Math.floor(position) : 0;
  return YEAR_CIRCLE_COLORS[((index % n) + n) % n];
}

/**
 * The year's own circle, beside its row. Draws nothing but the year and its colour -- the tap
 * belongs to the row around it (`YearList`), not to the circle, so that the whole row, and not
 * a 56 px target, is what opens a year.
 */
export function YearCircle({ year, position = 0, testID }) {
  const styles = useStyles();
  return (
    <View style={[styles.circle, { backgroundColor: yearCircleColor(position) }]} testID={testID}>
      <Text style={styles.circleText}>{year}</Text>
    </View>
  );
}

/**
 * One place on a list of years.
 *
 * @param {object} props
 * @param {object} [props.media] the preview media item for this place; absent means an empty box
 * @param {{name?: string, avatar?: string}} [props.face] the person's face mark, drawn over the
 *   top-left corner. Given on the first place of a row and nowhere else (FR-034); absent means
 *   no mark at all, never an invented one.
 * @param {number} [props.count] the year's memory count, drawn in the bottom-left corner. Shown
 *   with or without a picture -- a year of text-only memories still says how many there are.
 * @param {string} [props.words] words for an empty box ("Not born yet", "Died in 1998",
 *   "Couldn't load · Try again"). Ignored where there is a picture: a place with something in it
 *   has nothing to explain.
 * @param {{label?: string, onPress?: Function}} [props.action] an action under those words. No
 *   label means no button, so an empty box never offers one wired to nothing.
 * @param {string} [props.testID]
 * @param {string} [props.pictureTestID] for the tile itself
 * @param {string} [props.countTestID] for the count
 */
function YearCard({
  media,
  face,
  count,
  words,
  action,
  testID,
  pictureTestID,
  countTestID,
}) {
  const styles = useStyles();
  const hasPicture = !!media;
  const showsCount = Number.isFinite(count) && count > 0;
  const actionLabel = action?.label;

  return (
    <View
      style={[styles.place, hasPicture ? styles.placeFilled : styles.placeEmpty]}
      testID={testID}
    >
      {hasPicture ? (
        <DerivativeImage media={media} style={styles.picture} testID={pictureTestID} />
      ) : (
        (!!words || !!actionLabel) && (
          <View style={styles.wordsWrap}>
            {!!words && (
              <Text style={styles.words} numberOfLines={3}>
                {words}
              </Text>
            )}
            {!!actionLabel && (
              <TouchableOpacity
                style={styles.action}
                onPress={action?.onPress}
                accessibilityRole="button"
                accessibilityLabel={actionLabel}
              >
                <Text style={styles.actionText}>{actionLabel}</Text>
              </TouchableOpacity>
            )}
          </View>
        )
      )}

      {!!face && (
        <View style={styles.faceMark} pointerEvents="none">
          <Avatar src={face.avatar} name={face.name || ''} size={FACE_MARK_SIZE} />
        </View>
      )}

      {showsCount && (
        <View style={styles.count} testID={countTestID} pointerEvents="none">
          <Text style={styles.countText}>{count}</Text>
        </View>
      )}
    </View>
  );
}

export default React.memo(YearCard);

const useStyles = makeStyles((p) => ({
  circle: {
    width: YEAR_CIRCLE_SIZE,
    height: YEAR_CIRCLE_SIZE,
    borderRadius: YEAR_CIRCLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleText: {
    color: p.onMedia,
    fontSize: 13,
    fontWeight: '700',
  },
  // Width and height, never `flex` -- see "One size, measured once" above.
  place: {
    width: YEAR_CARD_WIDTH,
    height: YEAR_CARD_HEIGHT,
    borderRadius: 10,
    overflow: 'hidden',
  },
  placeFilled: {
    backgroundColor: p.timelineSurface,
  },
  placeEmpty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: p.timelineLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  picture: {
    width: '100%',
    height: '100%',
  },
  wordsWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  words: {
    color: p.timelineMuted,
    fontSize: 11,
    textAlign: 'center',
  },
  action: {
    marginTop: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.timelineLine,
  },
  actionText: {
    color: p.timelineText,
    fontSize: 11,
    fontWeight: '600',
  },
  faceMark: {
    position: 'absolute',
    left: 5,
    top: 5,
    borderRadius: FACE_MARK_SIZE / 2,
    borderWidth: 2,
    borderColor: p.onMedia,
    overflow: 'hidden',
  },
  count: {
    position: 'absolute',
    left: 5,
    bottom: 5,
    minWidth: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 7,
    backgroundColor: p.timelineScrim,
  },
  countText: {
    color: p.onMedia,
    fontSize: 11,
    fontWeight: '700',
  },
}));
