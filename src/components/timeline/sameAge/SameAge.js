/**
 * 041 T007 -- Same age's own screen: the people rail with any one, two or three chosen (FR-002),
 * and the list of ages below it (FR-003).
 *
 * <p>
 * Built the same mount-once-hide way `sameYear/SameYear.js` is (036 T012, FR-029): `TimelineScreen.js`
 * mounts this on first use (`sameAgeUsed`) and from then on only hides it, so this component has
 * to carry every piece of state the reader has set itself -- there is no `TimelineScreen.js` state
 * for it to lean on, the same reason `SameYear.js` is not a stateless body drawn by its caller.
 * </p>
 *
 * <h3>Why this is a component, and not a Hook call inlined into `TimelineScreen.js`</h3>
 * <p>
 * A first draft of this task called `useSameYearData` directly from `TimelineScreen.js`'s own
 * function body. Hooks cannot be gated the way a child component's mounting can -- unlike
 * `{sameAgeUsed && <SameAge/>}`, a Hook call sitting in the parent's own body runs on <i>every</i>
 * render of that parent, whatever `tabMode` says -- so it fetched Same age's three overviews from
 * the very first render of the Timeline tab, long before the reader had ever chosen Same age.
 * `TimelineScreen.sameYear.test.js`'s own "Same year has not been mounted at all yet: nothing is
 * read for anybody else" check is what caught it (it counts reads across a Generations-only
 * mount, and Same age's own three extra reads showed up in that count). Wrapping the same call in
 * this component, mounted only once `sameAgeUsed` is true, is the fix -- `SameYear.js` already
 * makes exactly this choice for the same reason.
 * </p>
 *
 * <h3>What this task builds, and what it deliberately leaves for later ones</h3>
 * <p>
 * FR-002 (the face row, chooser, father/mother switch) and FR-003 (the list of ages, a tap
 * opening the chosen people or, from a card, one person alone) are the whole of it. The rich age
 * page -- the large photo with ‹ › and full screen, Photos | Map, highlights by month, a memory
 * opened in place -- is `tasks.md` T008's own job, built from 036's parts fed with
 * `yearFor = birthYear + N`; what this file draws once an age is open is deliberately minimal (a
 * back control, "Age N", and the very same row the list itself draws, forced open and narrowed
 * when a card was tapped rather than the row). Same age's own place-tracking hook
 * (`useSameAgePlace.js`, `tasks.md` T017) and the dropped-person notice
 * (`SameAgeNotices.js`, T014) are later tasks too; this file's own `chosen`/`openAge`/`only`
 * state is local and, because the component itself is mounted once and only hidden, already
 * survives a tab switch for free -- but nothing here persists it beyond the app staying open, and
 * a relative with no birth year is simply left out of the chooser's effect on the list rather
 * than given the notice line FR-013 asks for.
 * </p>
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import PeopleRail from '../PeopleRail';
import { TIMELINE_TRAVEL_HEADING_STYLE } from '../timelineStyles';
import {
  isLastChosenPerson,
  normalizeChosen,
  toggleChosen,
} from '../sameYear/sameYearModel';
import { useSameYearData } from '../sameYear/useSameYearData';
import {
  TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT,
  TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT,
  TIMELINE_SAME_AGE_BACK_TO_AGES_TEXT,
  TIMELINE_TRAVEL_TO_AN_AGE_TEXT,
  TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT,
  timelineShowAllChosenText,
} from '../timelineWording';
import { personBirthYear } from './sameAgeModel';
import { buildAgeRows } from './sameAgeRows';
import SameAgeAges, { SameAgeRow } from './SameAgeAges';

const PRIMARY = '#4361ee';
const TEXT = '#E8EEF7';

const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/** The two views this component can be on, told to whoever mounted it -- the mirror of
 * `sameYear/useSameYearPlace.js`'s own `SAME_YEAR_VIEW`. */
export const SAME_AGE_VIEW = Object.freeze({ AGES: 'ages', AGE: 'age' });

/**
 * @param {object} props
 * @param {string} [props.readerBirthDate] `useAuth().user.birthDate` -- the reader's own profile
 *   date, for `sameAgeModel.personBirthYear`'s own `isSelf` branch (R1: "the reader's birth year
 *   comes from the profile first, then the family tree").
 * @param {(view: string) => void} [props.onViewChange] told which of the two views this is on
 *   (`SAME_AGE_VIEW`) whenever it changes -- `TimelineScreen.js` draws the brand and the switch
 *   only over the list of ages (FR-001), the same reason `SameYear.js` reports its own view up.
 */
export default function SameAge({ readerBirthDate = null, onViewChange }) {
  // The window of the line Same age shows -- its own, never Generations' or Same year's
  // (`data-model.md`: "Generations and Same year each keep their own"; Same age is a third).
  const [windowStart, setWindowStart] = useState(0);
  // One boolean per column, or `null` before anyone has tapped a face -- `sameYearModel.js`'s own
  // `normalizeChosen`/`toggleChosen` (FR-002: "exactly as Same year on the phone") treat `null`
  // exactly as "nobody has chosen, so everyone with a person in their column is".
  const [chosen, setChosen] = useState(null);
  // The age open on the "age open" view, or `null` while the list of ages is showing.
  const [openAge, setOpenAge] = useState(null);
  // FR-003's "a card [opens] that age showing only that person" -- the one column narrowed to,
  // while `openAge` is not null; cleared whenever the list of ages is showing again.
  const [only, setOnly] = useState(null);

  // The reads -- the very same `useSameYearData` Same year's own pane uses; Same age asks the
  // server nothing new (`spec.md`'s own Assumptions: "each person's existing year requests are
  // used at that person's own year"). `openYear` is left `null`: the list of ages is built from
  // each column's own *overview* (every calendar year they have something, already fetched for
  // the cards below), the same way Same year's own list of years needs no open year either --
  // reading a particular age's own highlights/all is `tasks.md` T008's job, once there is a full
  // age page to read them for.
  const data = useSameYearData({ window: windowStart, chosen, openYear: null });

  useEffect(() => {
    onViewChange?.(openAge === null ? SAME_AGE_VIEW.AGES : SAME_AGE_VIEW.AGE);
  }, [openAge, onViewChange]);

  // `sameAgeModel.personBirthYear`, with the reader's own profile date applied.
  const birthYearFor = useCallback(
    (person) => personBirthYear(person, readerBirthDate),
    [readerBirthDate],
  );
  // Read once per render, never stored: `sameAgeModel.js`'s own rule for "now" (see its header).
  const now = new Date().getFullYear();

  const chosenNormalized = normalizeChosen(chosen, data.columns);
  const note = useMemo(
    () => (chosenNormalized.some(
      (_isChosen, column) => isLastChosenPerson(chosen, data.columns, column),
    ) ? TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT : ''),
    [chosenNormalized, chosen, data.columns],
  );

  // FR-002: "exactly as Same year on the phone" -- the very function Same year's own face tap
  // calls (`SameYear.js`'s `chooseOrLeaveOut`).
  const chooseOrLeaveOut = useCallback((column) => {
    setChosen((prev) => toggleChosen(prev, data.columns, column));
  }, [data.columns]);

  // FR-003: "tapping the age MUST open the chosen people" -- `only` stays `null`, so every
  // chosen column's own card is drawn.
  const openAgeForEveryone = useCallback((age) => {
    setOpenAge(age);
    setOnly(null);
  }, []);

  // FR-003: "a card [opens] that age showing only that person."
  const openAgeForCard = useCallback((age, column) => {
    setOpenAge(age);
    setOnly(column);
  }, []);

  // The way back to the list of ages -- clears `only` too, so reopening any age (from the list,
  // or from a card) never inherits a narrowing left over from the age before.
  const closeAge = useCallback(() => {
    setOpenAge(null);
    setOnly(null);
  }, []);

  // FR-006's own "way back to everyone chosen" on Same year, carried over here for the same
  // reason: tapping one card narrows to them, and nothing otherwise offers a way back to the
  // rest once it has.
  const showEveryone = useCallback(() => setOnly(null), []);

  // The one row for the open age -- looked up from the very rows the list itself would draw
  // (`buildAgeRows`, shared and pure), never a second, differently-filtered computation: the list
  // and the opened row can therefore never disagree about what a given age holds.
  const openRow = useMemo(() => {
    if (openAge === null) return null;
    const { rows } = buildAgeRows({
      columns: data.columns,
      chosen,
      overviewByColumn: data.overviewByColumn,
      birthYearFor,
      now,
      width: data.columns.length,
    });
    return rows.find((row) => row.age === openAge) || { age: openAge, cards: [] };
  }, [openAge, data.columns, chosen, data.overviewByColumn, birthYearFor, now]);

  // FR-003's narrowing: every other column's slot is drawn empty, not removed -- the same "a
  // slot is kept, even empty" rule `SameAgeAges.js`'s own cards already follow for someone left
  // out of the chooser.
  const openCards = useMemo(() => {
    if (!openRow) return [];
    if (only === null) return openRow.cards;
    return openRow.cards.map((card) => (
      card.column === only ? card : { column: card.column, shown: false }
    ));
  }, [openRow, only]);

  const showEveryoneText = only === null ? '' : timelineShowAllChosenText(
    data.columns.reduce(
      (count, person, column) => (person && chosenNormalized[column] ? count + 1 : count),
      0,
    ),
  );

  const body = openAge === null ? (
    <>
      <PeopleRail
        steps={data.line.steps}
        path={data.line.path}
        canSwitch={data.line.canSwitch}
        chosen={chosenNormalized}
        onTapFace={(column) => chooseOrLeaveOut(column)}
        onChoose={data.line.choose}
        window={data.windowStart}
        onWindowChange={setWindowStart}
        heading={TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT}
        // T008's own cross-task flag, carried over from Same year's own `SameYear.js`: the
        // rail's default hint is Generations' meaning of a tap, which is wrong here too.
        faceHint={TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT}
        note={note}
      />

      {/* Shared with Generations' and Same year's own copy of this heading. */}
      <Text style={TIMELINE_TRAVEL_HEADING_STYLE}>{TIMELINE_TRAVEL_TO_AN_AGE_TEXT}</Text>

      <SameAgeAges
        columns={data.columns}
        chosen={chosen}
        overviewByColumn={data.overviewByColumn}
        birthYearFor={birthYearFor}
        now={now}
        readerStatus={data.readerOverview.status}
        onRetry={data.refresh}
        onRetryPerson={data.retryPerson}
        onOpenAge={openAgeForEveryone}
        onOpenCard={openAgeForCard}
      />
    </>
  ) : (
    // The "age open" view. Minimal, deliberately -- see this file's own header for what is and
    // is not built here yet.
    <>
      <View style={styles.headerWrap}>
        <TouchableOpacity
          testID="same-age-back"
          style={styles.back}
          onPress={closeAge}
          accessibilityRole="button"
          accessibilityLabel={`Back to ${TIMELINE_SAME_AGE_BACK_TO_AGES_TEXT}`}
          hitSlop={HIT_SLOP}
        >
          <Ionicons name="arrow-back" size={16} color={PRIMARY} />
          <Text style={styles.backText}>{TIMELINE_SAME_AGE_BACK_TO_AGES_TEXT}</Text>
        </TouchableOpacity>
        <Text style={styles.heading} testID="same-age-heading">{`Age ${openAge}`}</Text>
      </View>

      {!!showEveryoneText && (
        <TouchableOpacity
          style={styles.showEveryone}
          onPress={showEveryone}
          accessibilityRole="button"
          accessibilityLabel={showEveryoneText}
          hitSlop={HIT_SLOP}
          testID="same-age-show-everyone"
        >
          <Text style={styles.showEveryoneText}>{showEveryoneText}</Text>
        </TouchableOpacity>
      )}

      <SameAgeRow
        age={openAge}
        position={0}
        cards={openCards}
        onOpenCard={(_age, column) => setOnly(column)}
        onRetryPerson={data.retryPerson}
      />
    </>
  );

  return (
    <View style={styles.root} testID="same-age">
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerWrap: { paddingHorizontal: 18, paddingTop: 8 },
  // 041 T007: the "age open" view's own minimal header -- `SameYearHeader.js`'s own look (a back
  // control, the word in the link colour), kept simple since the richer header with ‹ › and the
  // calendar tap is `tasks.md` T008's own job.
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  backText: { color: PRIMARY, fontSize: 15 },
  heading: { color: TEXT, fontSize: 22, fontWeight: '700', marginTop: 8 },
  // FR-006's own "way back to everyone chosen", carried over for Same age's own narrowing.
  showEveryone: { alignSelf: 'flex-start', paddingHorizontal: 18, paddingVertical: 8 },
  showEveryoneText: { color: PRIMARY, fontSize: 14, fontWeight: '600' },
});
