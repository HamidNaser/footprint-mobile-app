/**
 * The family line across the top of the Timeline tab: three people of one line, joined by a line,
 * with the mother/father switch on it between two faces.
 *
 * <p>
 * <b>033 T023</b> built it as the years page's own people picker (FR-002, a direct port of the
 * web's `LineageRail.jsx`/`LineageSwitch.jsx`). <b>036 T008 reworks it into one row serving both
 * sides of the tab</b> -- Generations and Same year -- which is research R4's own decision
 * (owner, 2026-12-04): "rework it into three equal columns joined by a line, the existing
 * up-and-down mother/father switch on the line between two faces. It takes the set of chosen
 * columns: one on Generations (with the name and life years below), any number on Same year.
 * Every chosen face has a ring and a tick, the others are dimmed. Only `TS` draws it;
 * `tl/Gateway.js` uses its name helper, which stays."
 * </p>
 *
 * <h3>What changed, and the defect it closes</h3>
 * <ul>
 *   <li><b>Three equal columns, not a row that can shrink.</b> Each column is `flex: 1` of the
 *   space between the two generation steps, so a face never moves sideways because a name got
 *   longer or a switch appeared. FR-034's "three places of one size" below the row lines up with
 *   them. A line with fewer people in it than that is <b>padded out with empty places</b> rather
 *   than drawn narrow -- the same convention `useSameYearData` (T006) pads its own `columns` with,
 *   so the faces above and the year-cards below always have the same number of columns.</li>
 *   <li><b>The switch sits between two faces, never after the last one.</b> FR-002: "A line MUST
 *   join the faces, with the mother or father switch on it <b>between</b> two faces; it chooses
 *   which parent of the left-hand person takes the right-hand place, and the places beyond follow
 *   that choice." 033's version drew a switch after every face, including one past the last
 *   visible one (for a generation not on screen yet); that switch had no right-hand place to fill
 *   and is gone. Its line is chosen from the switch that appears beside it once the window has
 *   stepped back. The `depth` a switch reports is unchanged -- the left-hand person's own depth,
 *   which is what `useLifelineChain.choose` already takes.</li>
 *   <li><b>Every face stays on the row whatever is tapped</b> (FR-002, SC-008). This component
 *   never had the defect itself: the row restarted because `TimelineScreen` passed the tapped
 *   person to `useLifelineChain`, and the server built the line upward from <i>them</i>, so
 *   everyone younger left the row (research R14). The fix is R14's -- the line is always the
 *   reader's, and Generations keeps a chosen <b>depth</b> in it -- and it lands in T010's own
 *   caller. What belongs here, and is pinned by this file's tests, is that a tap moves nothing:
 *   `onTapFace` reports where the tap was and this component redraws nothing of its own.</li>
 * </ul>
 *
 * <h3>Presentational on purpose: what this component does not decide</h3>
 * <p>
 * It renders what it is told and reports taps. It holds no rule about <i>how many</i> people may
 * be chosen, which is the only way one row can serve both sides: Generations chooses exactly one
 * (FR-033) and Same year any one, two or three (FR-003), and both rules already exist upstream --
 * `sameYear/sameYearModel.js`'s `normalizeChosen`/`isLastChosenPerson`/`toggleChosen` (T003), held
 * by `useSameYearPlace` (T007). Those are deliberately <b>not</b> imported here: this file is
 * shared with Generations, which has choosing rules of its own, and a `tl/` component reaching
 * into `tl/sameYear/` would tie the two together for good. The coupling is at the prop level only,
 * and the prop shape is theirs: <b>`chosen` is one boolean per column</b>, parallel to the
 * columns, exactly what `normalizeChosen(chosen, columns)` answers -- so a caller hands its
 * answer straight in with nothing to convert.
 * </p>
 * <p>
 * The same goes for the <b>"at least one stays selected" note</b> (FR-003): whether it applies is
 * `isLastChosenPerson`'s answer, and it arrives here as the `note` string to draw. This file
 * states no wording of its own; `timelineWording.js` has
 * `TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT` for it.
 * </p>
 *
 * <h3>The window: controlled, or its own</h3>
 * <p>
 * Which three steps of the line are on screen is `data-model.md`'s `window` row, and
 * `useSameYearPlace`'s own header is explicit that it is "`PeopleRail`'s own (T008), shared with
 * Generations' rail and passed into `useSameYearData` beside `chosen`", held by whoever mounts the
 * hook. `useSameYearData` takes it as a plain integer -- the step the leftmost column is -- so that
 * is this component's `window` prop, and `onWindowChange` reports the step a generation arrow asks
 * for. Pass `window` and the row shows exactly that (the holder decides); pass none and it keeps
 * its own, as 033's caller still does, and still reports every move. Either way the value is
 * clamped the same way `useSameYearData` clamps it, so a window left pointing past a line that got
 * shorter shows the last three rather than nothing.
 * </p>
 * <p>
 * <b>A controlled window can hold somebody chosen off the row</b> -- a generation arrow moves the
 * window and must never move whose years are shown, so on a long line the chosen column can leave
 * the three on screen. The ring, the tick and the dimming are per column and simply go, which is
 * honest: none of the three faces on the row is the chosen one. The <b>caption is not</b>, because
 * it names a person rather than marking a column, and naming the first face on the row while the
 * years underneath belong to somebody else is worse than naming nobody. So a caller holding the
 * window passes `captionPerson` and the caption follows the choice, not the window (036 T010 fix
 * round 1, Important 3).
 * </p>
 *
 * <h3>Kept from 033, deliberately</h3>
 * <ul>
 *   <li><b>Both switch halves are always drawn</b>, the absent or unswitchable side dimmed and
 *   unpressable rather than hidden -- the web's own `LineageSwitch` rule, so the row does not jump
 *   as the window moves. `Gateway.js`'s own header names this as the one place its rule differs.</li>
 *   <li><b>No `columns` layout.</b> The web's `LineageRail` has a second, side-by-side grid mode;
 *   the phone has no such grid (FR-028), so the prop is not ported.</li>
 *   <li><b>`realName` / `shortName`</b>, unchanged and still exported: `Gateway.js` imports
 *   `shortName` (research R4: "`tl/Gateway.js` uses its name helper, which stays").</li>
 *   <li><b>`Avatar.js`</b> for the faces, and the ring/tick/dimming of `journal/FacesRow.js` --
 *   this app's own existing treatment of a chosen face, not anything taken from the prototype,
 *   which settles content, arrangement and taps and never styling.</li>
 *   <li><b>"1940 – 2019" rather than "1940 – present"</b> as soon as a `deathYear` arrives
 *   (research R12: "`PeopleRail` is not changed for this; a test states it").</li>
 * </ul>
 */

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Avatar from '../Avatar';
import {
  TIMELINE_FACE_OPENS_YEARS_HINT_TEXT,
  TIMELINE_WHOSE_STORY_HEADING_TEXT,
  timelineRealName,
  timelineShortName,
} from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

/** One step per generation -- the same literal strings `LifelineApi.js`'s `path` travels as
 * (`path=father,mother`), and the web's own `useLifelineChain.js` exports under these names. */
export const FATHER = 'father';
export const MOTHER = 'mother';

/** How many generations are on screen at once (the web's own `LineageRail.VISIBLE`, and
 * `useSameYearData.SAME_YEAR_COLUMNS`). Depth is not capped; the window moves. */
export const VISIBLE = 3;







/** The avatar's own diameter, and so where the joining line and the switches sit: on the faces'
 * own centre line, not under them. */
const FACE = 48;
const SWITCH_WIDTH = 26;
/** Two halves of (3 + 14 + 3) plus the wrapper's own 2 above and below -- what the switch has to
 * be offset by to sit centred on the line rather than hanging off it. */
const SWITCH_HEIGHT = 44;

/**
 * The person's own real name, and "You" for the signed-in viewer's own step -- <b>036 T030 moved
 * the definitions into `timelineWording.js`</b> and left these two names exactly where they were.
 *
 * <p>
 * Why: Same year words the reader as "You" in six more places than this row (the year page's own
 * rows, each listed memory's line, the large photo's badge, the full-screen caption, the count
 * lines and the "and N more" offers), and one of those -- `sameYear/sameYearModel.js` -- is a
 * deliberately pure module that imports no React. It cannot import this file, so the rule moved
 * somewhere both can reach rather than being written a second time. Nothing about the behaviour
 * changed, `Gateway.js`'s own `import { shortName } from './PeopleRail'` still resolves, and this
 * file's tests still exercise the same two names.
 * </p>
 */
export const realName = timelineRealName;
export const shortName = timelineShortName;

/** "1992 – present", or "1940 – 2019" once the server sends a death year (research R12). The
 * backend writes a literal `0` for an unknown year, which `!person?.birthYear` reads as unknown. */
export function lifespan(person) {
  if (!person?.birthYear) return '';
  return person.deathYear
    ? `${person.birthYear} – ${person.deathYear}`
    : `${person.birthYear} – present`;
}

/** The father/mother switch sitting on the line between one face and the next -- the web's own
 * `LineageSwitch.jsx`, inlined here rather than a second file: nothing else in this app ever
 * mounts a generation switch on its own. `depth` is the <i>left-hand</i> person's own step, whose
 * parents it offers for the place on its right (FR-002). */
function GenerationSwitch({
  depth, chosen, hasFather, hasMother, fatherName, motherName, onChoose, style,
}) {
  const styles = useStyles();
  const { palette } = useLook();
  const isMother = chosen === MOTHER;

  return (
    <View style={[styles.switchWrap, style]} testID={`people-rail-switch-${depth}`}>
      <TouchableOpacity
        testID={`people-rail-father-${depth}`}
        style={styles.switchHalf}
        disabled={!hasFather}
        onPress={() => hasFather && onChoose?.(depth, FATHER)}
        accessibilityRole="button"
        accessibilityState={{ disabled: !hasFather, selected: hasFather && !isMother }}
        accessibilityLabel={
          hasFather
            ? `Follow the father${fatherName ? `, ${fatherName}` : ''}`
            : 'No father recorded'
        }
      >
        <Ionicons name="male" size={14} color={!hasFather ? palette.timelineDisabled : (isMother ? palette.timelineMuted : palette.primaryText)} />
      </TouchableOpacity>
      <TouchableOpacity
        testID={`people-rail-mother-${depth}`}
        style={styles.switchHalf}
        disabled={!hasMother}
        onPress={() => hasMother && onChoose?.(depth, MOTHER)}
        accessibilityRole="button"
        accessibilityState={{ disabled: !hasMother, selected: hasMother && isMother }}
        accessibilityLabel={
          hasMother
            ? `Follow the mother${motherName ? `, ${motherName}` : ''}`
            : 'No mother recorded'
        }
      >
        <Ionicons name="female" size={14} color={!hasMother ? palette.timelineDisabled : (isMother ? palette.primaryText : palette.timelineMuted)} />
      </TouchableOpacity>
    </View>
  );
}

/** One column's share of the row, as a percentage of it -- what the joining line is inset by (half
 * a column, to start and end on the first and last faces' own centres) and where each switch sits
 * (on a column boundary). */
function percent(fraction) {
  return `${fraction * 100}%`;
}

/**
 * @param {Array<{person: object|null, father: object|null, mother: object|null}>} steps one entry
 *   per generation, newest first -- `useLifelineChain`'s own `steps` (real chain, or the
 *   overview's own lineage with no alternatives while switching is unavailable). A step with no
 *   `person` draws an empty place, and a line shorter than the window is padded out with such
 *   places, so the row is always as many columns wide as the window is.
 * @param {string[]} path the path as `useLifelineChain` currently has it chosen, one `FATHER`/
 *   `MOTHER` per generation already switched.
 * @param {boolean} canSwitch whether there is genuinely a choice to offer at all -- false while
 *   loading, false with no usable chain (not deployed, no such person, a thrown error) and false
 *   for the chain-fallback case (`useLifelineChain`'s own degrade -- see that file's header).
 *   Both switch halves are still drawn, dimmed and unpressable.
 * @param {boolean[]} [chosen] one boolean per <b>column</b> (not per person, not per depth) --
 *   `sameYearModel.normalizeChosen`'s own answer, handed straight in. Every chosen face carries a
 *   ring and a tick and the rest are dimmed; with nobody chosen, nobody is dimmed.
 * @param {boolean[]} [alwaysDimmed] 041 T014 fix round 1 (FR-013, "their face MUST be faded"):
 *   one boolean per column, read <i>in addition to</i> `chosen`'s own "the rest are dimmed" rule
 *   -- a column named here is dimmed <i>unconditionally</i>, never only "while somebody else is
 *   chosen". Without this, a column forced permanently unchosen by a caller (Same age's own
 *   dropped relative, who must never be choosable at all) still reads as <i>not</i> dimmed the
 *   moment nobody else on the row happens to be chosen either (`anyChosen` false) -- reachable by
 *   tapping off every other face one at a time, which this component places no rule against (a
 *   caller may always refuse that tap for its own reasons, as Same age's own dropped column does,
 *   but this component cannot assume every caller will). Omit it, or name nobody, and every
 *   column dims exactly as it always has -- this is additive, read by no caller before Same age's
 *   own (036's and 033's callers pass nothing and are unaffected).
 * @param {string|null} [selectedPersonId] 033's own way of saying the same thing for exactly one
 *   person, read only when `chosen` is absent: the column holding this person is the chosen one.
 * @param {(column: number, person: object|null, depth: number) => void} [onTapFace] a face was
 *   tapped, with the column it sits in, whoever is in it, and that column's step in the line.
 *   What a tap <i>means</i> is the caller's (choose on Generations, choose-or-leave-out on Same
 *   year); nothing here moves or removes a face.
 * @param {(person: object|null) => void} [onSelectPerson] 033's own face-tap callback, still
 *   called beside `onTapFace`.
 * @param {(depth: number, parent: 'father'|'mother') => void} [onChoose] a switch half was tapped,
 *   at the depth of the person whose parent it offers.
 * @param {number} [window] which step of the line the leftmost column is, when the caller holds
 *   the window itself (`useSameYearData`'s own `window`). Absent: this component keeps its own.
 * @param {(start: number) => void} [onWindowChange] a generation arrow was tapped, with the step
 *   it asks for.
 * @param {boolean} [showLifeYears] draw the chosen person's name and life years below the row
 *   (FR-033, Generations). Same year's own states have no such line.
 * @param {object|null} [captionPerson] whose name and life years the line below the row carries,
 *   when the caller knows and this component cannot. <b>Fix (036 T010 code review, Important
 *   3):</b> the chosen depth can be scrolled off the window by a generation arrow, and the caption
 *   then fell back to naming the first face on the row -- while the years listed underneath still
 *   belonged to the person actually chosen, so the row named the wrong person rather than merely
 *   nobody. Pass this and the caption names whoever is actually chosen whether or not their column
 *   is on screen; omit it (Same year, 033's own caller) and it is worked out from `chosen` as
 *   before. `null` is a value, meaning "nobody": only `undefined` falls back.
 * @param {string} [note] the "at least one person stays selected" note to draw below the row, or
 *   empty for none (FR-003). Whether it applies is `isLastChosenPerson`'s answer, upstream.
 * @param {string} [heading] the row's own heading.
 * @param {string} [faceHint] what tapping a face does, for a screen reader -- the face's
 *   `accessibilityHint`, which is where a screen reader expects the <i>consequence</i> of a tap
 *   rather than in its label. Defaults to Generations' own meaning of a tap (it opens that
 *   person's years, FR-033), the same way `heading` defaults to Generations' heading, so a caller
 *   that passes nothing still announces something. <b>Same year must pass its own</b>: there a tap
 *   chooses or leaves out a person (FR-003), which the default would word wrongly.
 * @param {number} [visible] how many columns the window is wide.
 */
export default function PeopleRail({
  steps = [],
  path = [],
  canSwitch = false,
  chosen,
  alwaysDimmed,
  selectedPersonId,
  onTapFace,
  onSelectPerson,
  onChoose,
  window: windowProp,
  onWindowChange,
  showLifeYears = false,
  captionPerson,
  note = '',
  heading = TIMELINE_WHOSE_STORY_HEADING_TEXT,
  faceHint = TIMELINE_FACE_OPENS_YEARS_HINT_TEXT,
  visible = VISIBLE,
}) {
  const styles = useStyles();
  const { palette } = useLook();
  const [ownStart, setOwnStart] = useState(0);

  if (!steps.length) return null;

  const width = Number.isInteger(visible) && visible > 0 ? visible : VISIBLE;
  const maxStart = Math.max(0, steps.length - width);
  const isControlled = Number.isInteger(windowProp);
  const asked = isControlled ? windowProp : ownStart;
  const start = Math.min(Math.max(0, asked), maxStart);
  // The window is always `width` places wide, padded with empty ones past the end of a line
  // shorter than it -- exactly the convention `useSameYearData` (T006) uses for its own
  // `columns`, which it pads to the same width with `null`, and which `normalizeChosen` (T003)
  // therefore always answers `width` booleans for. T011 draws one year-card column per entry of
  // that padded array, so padding here is what keeps the faces above and the cards below lined up
  // (FR-002's "three people", FR-034's "three places of one size") on a two-person line.
  const inWindow = steps.slice(start, start + width);
  const shown = inWindow.length >= width
    ? inWindow
    : inWindow.concat(
      Array.from({ length: width - inWindow.length }, () => ({ person: null })),
    );
  const columnCount = shown.length;

  const moveWindow = (next) => {
    if (!isControlled) setOwnStart(next);
    onWindowChange?.(next);
  };

  // Chosen-ness is kept by column (research R3), so a column's marking stays with the column when
  // the parent or the window changes. 033's caller says the same thing by person instead; that is
  // read as "the column this person is standing in", never as a rule about how many may be chosen.
  const isChosenColumn = (column, person) => {
    if (Array.isArray(chosen)) return chosen[column] === true;
    if (selectedPersonId === undefined || selectedPersonId === null) return false;
    return Boolean(person) && person.personId === selectedPersonId;
  };
  const anyChosen = shown.some((step, column) => isChosenColumn(column, step.person));

  // Whose name and life years the line below the row carries. The caller's own answer wins when it
  // gives one (`captionPerson`) -- it is the only one that can name somebody the window has
  // scrolled off the row (036 T010 fix round 1, Important 3). Otherwise: the first chosen person,
  // or -- with nobody chosen (a line still loading, a caller with no selection yet) -- the first on
  // the row, which is what 033 already named rather than leaving the line blank.
  const namedInCaption = captionPerson !== undefined
    ? captionPerson
    : (
      shown.find((step, column) => isChosenColumn(column, step.person))?.person
      || shown[0]?.person
      || null
    );

  // The line joins the faces, so it starts and ends on the first and last face's own centre -- not
  // on an empty place's. With every place filled that is half a column in from each end, as
  // before; with the line padded out it stops at the last real face rather than dangling into the
  // empty places beyond it.
  const faceColumns = shown
    .map((step, column) => (step.person ? column : -1))
    .filter((column) => column >= 0);
  const firstFace = faceColumns.length ? faceColumns[0] : 0;
  const lastFace = faceColumns.length ? faceColumns[faceColumns.length - 1] : columnCount - 1;
  const lineLeft = percent((firstFace + 0.5) / columnCount);
  const lineRight = percent((columnCount - lastFace - 0.5) / columnCount);

  return (
    <View testID="people-rail">
      <Text style={styles.heading}>{heading}</Text>

      <View style={styles.row}>
        {/* Both generation steps keep their place whether or not there is anywhere to step, so
            the columns never shift sideways as the window reaches either end of the line. */}
        <View style={styles.stepSlot}>
          {start > 0 && (
            <TouchableOpacity
              testID="people-rail-newer"
              style={styles.step}
              onPress={() => moveWindow(start - 1)}
              accessibilityRole="button"
              accessibilityLabel="Show a more recent generation"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="chevron-back" size={18} color={palette.timelineMuted} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.columns}>
          {/* The line that joins the faces, drawn first so every face sits over it. */}
          <View
            testID="people-rail-line"
            pointerEvents="none"
            style={[styles.line, { left: lineLeft, right: lineRight }]}
          />

          {shown.map((step, column) => {
            const depth = start + column;
            const person = step.person || null;
            const isChosen = isChosenColumn(column, person);
            // 041 T014 fix round 1 (FR-013): `alwaysDimmed`'s own column wins outright, whatever
            // `anyChosen` says -- see that prop's own doc for the reachable state this closes
            // (every other column tapped off, `anyChosen` false, and a permanently-unchoosable
            // column reading as not dimmed because nothing else is chosen either).
            const forcedDim = Array.isArray(alwaysDimmed) && alwaysDimmed[column] === true;
            const dimmed = forcedDim || (anyChosen && !isChosen);

            return (
              <View
                key={person?.personId ?? `column-${depth}`}
                style={styles.column}
                testID={`people-rail-column-${column}`}
              >
                {person ? (
                  <TouchableOpacity
                    testID={`people-rail-face-${person.personId ?? depth}`}
                    style={styles.face}
                    onPress={() => {
                      onTapFace?.(column, person, depth);
                      onSelectPerson?.(person);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isChosen }}
                    accessibilityLabel={`${shortName(person)}${isChosen ? ', chosen' : ''}`}
                    accessibilityHint={faceHint}
                  >
                    <View
                      testID={`people-rail-ring-${column}`}
                      style={[
                        styles.ring,
                        isChosen && styles.ringChosen,
                        dimmed && styles.ringDimmed,
                      ]}
                    >
                      <Avatar src={person.avatar} name={realName(person)} size={FACE} />
                      {isChosen && (
                        <View style={styles.tick} testID={`people-rail-tick-${column}`}>
                          <Ionicons name="checkmark" size={11} color={palette.onPrimary} />
                        </View>
                      )}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.name, isChosen && styles.nameChosen, dimmed && styles.nameDimmed]}
                    >
                      {shortName(person)}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  // A line shorter than the window: the place stays, empty, so the columns that do
                  // hold somebody keep their own place and width.
                  <View testID={`people-rail-empty-${column}`} style={styles.empty} />
                )}
              </View>
            );
          })}

          {/* One switch per gap between two drawn faces, sitting on the line at the boundary
              between their columns (FR-002). It is laid over the columns rather than placed
              between them so that the columns stay equal whatever the switch is doing. */}
          {shown.slice(0, Math.max(0, columnCount - 1)).map((step, column) => {
            const depth = start + column;
            // Between two faces, and only between two faces (FR-002): an empty place has nobody
            // to be anybody's parent, and nobody for a parent to be placed beside.
            if (!step.person || !shown[column + 1]?.person) return null;
            return (
              <GenerationSwitch
                key={`switch-${depth}`}
                depth={depth}
                chosen={path[depth] === MOTHER ? MOTHER : FATHER}
                hasFather={Boolean(step.father) && canSwitch}
                hasMother={Boolean(step.mother) && canSwitch}
                fatherName={step.father?.name}
                motherName={step.mother?.name}
                onChoose={onChoose}
                style={{ left: percent((column + 1) / columnCount), marginLeft: -SWITCH_WIDTH / 2 }}
              />
            );
          })}
        </View>

        <View style={styles.stepSlot}>
          {start < maxStart && (
            <TouchableOpacity
              testID="people-rail-older"
              style={styles.step}
              onPress={() => moveWindow(start + 1)}
              accessibilityRole="button"
              accessibilityLabel="Show an earlier generation"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="chevron-forward" size={18} color={palette.timelineMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* FR-033: "Their name and life years stay below the row" -- Generations only, which is why
          it is asked for rather than always drawn. Each face carries its own name above. */}
      {showLifeYears && namedInCaption && (
        <View style={styles.caption} testID="people-rail-caption">
          <Text style={styles.captionName}>{shortName(namedInCaption)}</Text>
          {!!lifespan(namedInCaption) && (
            <Text style={styles.captionYears}>{lifespan(namedInCaption)}</Text>
          )}
        </View>
      )}

      {!!note && (
        <Text style={styles.note} testID="people-rail-note">{note}</Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  heading: {
    color: p.timelineMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: 18,
    marginTop: 14,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
  },
  // Always there, step or no step, so the columns do not shift as the window reaches an end.
  stepSlot: { width: 26, paddingTop: (FACE - 18) / 2, alignItems: 'center' },
  step: { padding: 4 },
  columns: { flex: 1, flexDirection: 'row', position: 'relative' },
  column: { flex: 1, alignItems: 'center' },
  line: {
    position: 'absolute',
    top: FACE / 2,
    height: 1,
    backgroundColor: p.timelineLine,
  },
  face: { alignItems: 'center' },
  // The ring is always drawn, transparent when the face is not chosen, so a face does not grow by
  // two points the moment it is -- `journal/FacesRow.js`'s own treatment of a chosen face.
  ring: {
    borderRadius: (FACE + 6) / 2,
    borderWidth: 2,
    borderColor: p.transparent,
    padding: 1,
    opacity: 1,
  },
  ringChosen: { borderColor: p.primary },
  // Dimmed, not removed, and still tappable -- the whole point is that the person stays on the row.
  ringDimmed: { opacity: 0.35 },
  tick: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: p.primary,
    borderWidth: 2,
    borderColor: p.onMedia,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { width: FACE, height: FACE },
  name: { marginTop: 4, fontSize: 11, color: p.timelineMuted },
  nameChosen: { color: p.timelineText, fontWeight: '700' },
  nameDimmed: { opacity: 0.35 },
  switchWrap: {
    position: 'absolute',
    top: (FACE - SWITCH_HEIGHT) / 2,
    width: SWITCH_WIDTH,
    flexDirection: 'column',
    alignItems: 'center',
    borderRadius: 999,
    backgroundColor: p.timelinePanel,
    paddingVertical: 2,
  },
  switchHalf: { paddingVertical: 3, paddingHorizontal: 5, alignItems: 'center' },
  caption: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    paddingHorizontal: 18,
    marginTop: 6,
  },
  captionName: { color: p.timelineText, fontSize: 14, fontWeight: '700' },
  captionYears: { color: p.timelineMuted, fontSize: 12 },
  note: { color: p.timelineMuted, fontSize: 12, paddingHorizontal: 18, marginTop: 6 },
}));
