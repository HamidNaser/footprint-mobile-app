/**
 * 036 T011 -- `sy/SameYearYears.js`: Same year's own list of years (FR-004, FR-005, FR-006,
 * FR-026, FR-027, FR-034).
 *
 * What is pinned here, and why each one is a test rather than a reading of the component:
 *   - one card per **shown** column on every listed year, newest first, and a year only an
 *     unchosen person has in it is not listed at all (FR-004, US1-2);
 *   - **cards never grow and never move** when others are left out -- checked as a property over
 *     every non-empty choice of three people, not on one example (FR-004, FR-034);
 *   - each of `gapWording`'s six answers drawn as FR-026 requires it, through a real `YearCard`:
 *     the content, "Not born yet", "Died in {year}", the loading word, "Couldn't load · Try
 *     again", and -- the one the owner settled on 2026-12-04 -- an **empty box with no words**
 *     where a loaded person simply has nothing saved;
 *   - FR-005: a card holding something shows even for a year after that person's death;
 *   - the **whole list** says "Try again" when the reader's own line cannot load, which is a
 *     different failure from one person's card failing (FR-027, research R3);
 *   - "There is nothing yet" only once **every** shown person has loaded -- never while one is
 *     still loading, and never when one has failed (FR-027, SC-004);
 *   - tapping a year, and tapping one card, report through the two callbacks T007 already has
 *     (`openYear` / `openCard`), and this component navigates nothing itself (FR-006).
 *
 * `DerivativeImage` is mocked as a bare host element the same way `YearList.test.js` already
 * does it, so a test can read which media item a card was handed without the real derivative
 * poller.
 */

import React from 'react';
import { act, create } from 'react-test-renderer';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity } from 'react-native';

import SameYearYears from '../SameYearYears';
import {
  YEAR_CARD_WIDTH,
  YEAR_CARD_HEIGHT,
  YEAR_CIRCLE_COLORS,
} from '../../YearCard';
import { SameYearStatus } from '../sameYearModel';
import {
  TIMELINE_NOT_BORN_YET_TEXT,
  TIMELINE_RETRY_BUTTON_TEXT,
  TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT,
  TIMELINE_SAME_YEAR_LOADING_TEXT,
  TIMELINE_SAME_YEAR_NOTHING_YET_TEXT,
  TIMELINE_YEARS_LOAD_ERROR_TEXT,
} from '../../timelineWording';

jest.mock('../../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});

// ---------------------------------------------------------------------------------------------
// Fixtures -- the shapes `useSameYearData` (T006) actually hands out.
// ---------------------------------------------------------------------------------------------

const media = (id) => ({ id, thumbnailUrl: `https://example.test/${id}.jpg` });

const person = (id, name, extra) => ({
  personId: id, name, avatar: null, isSelf: false, ...extra,
});

const YOU = person('p1', 'Nadia', { isSelf: true, birthYear: 1990 });
const SAMI = person('p2', 'Sami', { birthYear: 1962 });
const YUSUF = person('p3', 'Yusuf', { birthYear: 1938 });

const COLUMNS = [YOU, SAMI, YUSUF];

const yearRow = (year, momentCount, previewMedia = []) => ({
  year,
  momentCount,
  previewMedia,
  isBirthYear: false,
  milestones: [],
});

/** One column's overview read, ready: `{ status, overview: { person, years } }` -- the second of
 * the two shapes `sameYearModel` reads, which is the one T006 produces. */
const ready = (who, years) => ({
  status: SameYearStatus.READY,
  overview: { person: who, years },
  error: null,
});

const loadingRead = () => ({ status: SameYearStatus.LOADING, overview: null, error: null });
const failedRead = () => ({
  status: SameYearStatus.FAILED, overview: null, error: new Error('boom'),
});

/** The three people, each with something in 2019 and their own extra year. */
function threeReady() {
  return {
    0: ready(YOU, [yearRow(2022, 1, [media('n22')]), yearRow(2019, 7, [media('n19')])]),
    1: ready(SAMI, [yearRow(2019, 6, [media('s19')]), yearRow(2015, 1, [media('s15')])]),
    2: ready(YUSUF, [yearRow(2019, 5, [media('y19')]), yearRow(1960, 2, [media('y60')])]),
  };
}

// ---------------------------------------------------------------------------------------------
// Helpers -- the same ones `YearList.test.js` uses, so the two files read alike.
// ---------------------------------------------------------------------------------------------

function texts(treeOrNode) {
  const root = treeOrNode.root || treeOrNode;
  return root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children)
      ? node.props.children.flat(3)
      : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const isHost = (node) => typeof node.type === 'string';

function byTestId(treeOrNode, matches) {
  const root = treeOrNode.root || treeOrNode;
  return root.findAll((node) => isHost(node)
    && typeof node.props?.testID === 'string'
    && matches(node.props.testID));
}

function one(treeOrNode, testID) {
  return byTestId(treeOrNode, (id) => id === testID)[0];
}

function slot(tree, year, column) {
  return one(tree, `same-year-${year}-slot-${column}`);
}

function card(tree, year, column) {
  return one(tree, `same-year-${year}-card-${column}`);
}

function slots(tree, year) {
  return byTestId(tree, (id) => id.startsWith(`same-year-${year}-slot-`));
}

function pictures(node) {
  return node.findAllByType('DerivativeImage');
}

function faceMarks(node) {
  return node.findAll((n) => n.type && n.type.displayName === 'Avatar');
}

function size(node) {
  const flat = StyleSheet.flatten(node.props.style) || {};
  return { width: flat.width, height: flat.height, flex: flat.flex };
}

/** A pressable by its own testID, as the component instance, so `onPress` can be fired. */
function pressable(tree, testID) {
  return tree.root.findAll(
    (node) => node.type === TouchableOpacity && node.props?.testID === testID,
  )[0];
}

function pressableContaining(tree, matcher) {
  return tree.root.findAll((node) => {
    if (node.type !== TouchableOpacity) return false;
    if (typeof node.props?.onPress !== 'function') return false;
    return node.findAllByType(Text).some((t) => {
      const children = Array.isArray(t.props.children)
        ? t.props.children.flat(3)
        : [t.props.children];
      return matcher.test(
        children.filter((c) => typeof c === 'string' || typeof c === 'number').join(''),
      );
    });
  })[0];
}

async function mount(props) {
  let tree;
  await act(async () => {
    tree = create(
      <SameYearYears
        columns={COLUMNS}
        chosen={[true, true, true]}
        only={null}
        overviewByColumn={threeReady()}
        readerStatus={SameYearStatus.READY}
        {...props}
      />,
    );
  });
  // FlatList schedules a real setTimeout for its own cell-measurement pass.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return tree;
}

// ---------------------------------------------------------------------------------------------

describe('SameYearYears -- the listed years and their cards (FR-004)', () => {
  it('lists every year a shown person has something in, newest first, one card per column', async () => {
    const tree = await mount({});

    const all = texts(tree);
    const order = ['2022', '2019', '2015', '1960'].map((y) => all.indexOf(y));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);
    expect(order[2]).toBeLessThan(order[3]);

    // 2019: all three have something, so all three cards hold their own picture and count.
    expect(pictures(card(tree, 2019, 0))[0].props.media.id).toBe('n19');
    expect(pictures(card(tree, 2019, 1))[0].props.media.id).toBe('s19');
    expect(pictures(card(tree, 2019, 2))[0].props.media.id).toBe('y19');
    expect(texts(card(tree, 2019, 0))).toContain('7');
    expect(texts(card(tree, 2019, 1))).toContain('6');
    expect(texts(card(tree, 2019, 2))).toContain('5');

    // Each card carries its own person's face mark -- every card, not only the first.
    expect(faceMarks(card(tree, 2019, 0))[0].props.name).toBe('Nadia');
    expect(faceMarks(card(tree, 2019, 1))[0].props.name).toBe('Sami');
    expect(faceMarks(card(tree, 2019, 2))[0].props.name).toBe('Yusuf');
  });

  it('a year circle takes its colour from the row position, as on Generations (FR-034)', async () => {
    const tree = await mount({});
    const colourOf = (year) => StyleSheet.flatten(
      one(tree, `same-year-${year}-circle`).props.style,
    ).backgroundColor;

    expect([2022, 2019, 2015, 1960].map(colourOf))
      .toEqual(YEAR_CIRCLE_COLORS.slice(0, 4));
  });

  it('a year only an unchosen person has in it is not listed (US1-2)', async () => {
    const tree = await mount({ chosen: [true, false, true] });

    // 2015 is Sami's alone, and Sami is left out.
    expect(texts(tree)).not.toContain('2015');
    expect(texts(tree)).toContain('2019');
    expect(texts(tree)).toContain('1960');
  });

  it('an unchosen column draws no card at all -- not an empty box, nothing', async () => {
    const tree = await mount({ chosen: [true, false, true] });

    expect(card(tree, 2019, 1)).toBeUndefined();
    expect(slot(tree, 2019, 1)).toBeDefined();
    expect(pictures(slot(tree, 2019, 1))).toHaveLength(0);
    expect(texts(slot(tree, 2019, 1))).toEqual([]);
  });
});

describe('SameYearYears -- cards never grow and never move (FR-004, FR-034)', () => {
  const CHOICES = [
    [true, true, true],
    [true, true, false],
    [true, false, true],
    [false, true, true],
    [true, false, false],
    [false, true, false],
    [false, false, true],
  ];

  it('every slot keeps the one card size and its own column, for every choice of people', async () => {
    const expected = { width: YEAR_CARD_WIDTH, height: YEAR_CARD_HEIGHT, flex: undefined };

    for (const chosen of CHOICES) {
      // eslint-disable-next-line no-await-in-loop
      const tree = await mount({ chosen });

      // 2019 is the one year all three have something in, so it is listed for every choice.
      expect(slots(tree, 2019)).toHaveLength(COLUMNS.length);
      slots(tree, 2019).forEach((node) => {
        expect(size(node)).toEqual(expected);
      });

      chosen.forEach((isChosen, column) => {
        const node = card(tree, 2019, column);
        if (isChosen) {
          expect(size(node)).toEqual(expected);
          // The card is still that person's own, in that person's own column.
          expect(faceMarks(node)[0].props.name).toBe(COLUMNS[column].name);
          expect(pictures(node)[0].props.media.id).toBe(['n19', 's19', 'y19'][column]);
        } else {
          expect(node).toBeUndefined();
        }
      });
    }
  });

  it('nothing on a row stretches a card to fill the room others leave', async () => {
    const tree = await mount({ chosen: [true, false, false] });

    slots(tree, 2019).forEach((node) => {
      expect(StyleSheet.flatten(node.props.style).flex).toBeUndefined();
      expect(StyleSheet.flatten(node.props.style).flexGrow).toBeUndefined();
    });
    expect(size(card(tree, 2019, 0)))
      .toEqual({ width: YEAR_CARD_WIDTH, height: YEAR_CARD_HEIGHT, flex: undefined });
  });
});

describe('SameYearYears -- the six gap states on a card (FR-026)', () => {
  it('draws the content when the person has something that year', async () => {
    const tree = await mount({});

    expect(pictures(card(tree, 2022, 0))).toHaveLength(1);
    expect(texts(card(tree, 2022, 0))).toContain('1');
  });

  it('says "Not born yet" for a year before the person was born', async () => {
    const tree = await mount({});

    // 1960 is Yusuf's year; Nadia (1990) and Sami (1962) were not born.
    expect(texts(card(tree, 1960, 0))).toContain(TIMELINE_NOT_BORN_YET_TEXT);
    expect(texts(card(tree, 1960, 1))).toContain(TIMELINE_NOT_BORN_YET_TEXT);
    expect(pictures(card(tree, 1960, 0))).toHaveLength(0);
  });

  it('says "Died in {year}" for a year after the person died, with nothing of theirs then', async () => {
    const hana = person('p4', 'Hana', { birthYear: 1940, deathYear: 2019 });
    const tree = await mount({
      columns: [YOU, SAMI, hana],
      overviewByColumn: {
        ...threeReady(),
        2: ready(hana, [yearRow(2019, 5, [media('h19')])]),
      },
    });

    expect(texts(card(tree, 2022, 2))).toContain('Died in 2019');
    expect(pictures(card(tree, 2022, 2))).toHaveLength(0);
  });

  it('a card holding something shows even for a year after that death (FR-005)', async () => {
    const hana = person('p4', 'Hana', { birthYear: 1940, deathYear: 2015 });
    const tree = await mount({
      columns: [YOU, SAMI, hana],
      overviewByColumn: {
        ...threeReady(),
        2: ready(hana, [yearRow(2019, 5, [media('h19')]), yearRow(2015, 1, [media('h15')])]),
      },
    });

    // 2019 is after Hana's death and she has something dated in it: the content wins over
    // "Died in 2015" (gapWording's step 3 before its step 5).
    expect(pictures(card(tree, 2019, 2))[0].props.media.id).toBe('h19');
    expect(texts(card(tree, 2019, 2))).toContain('5');
    expect(texts(card(tree, 2019, 2))).not.toContain('Died in 2015');
  });

  it('says the loading word for a person whose overview has not landed, never an empty box', async () => {
    const tree = await mount({
      overviewByColumn: { ...threeReady(), 1: loadingRead() },
    });

    expect(texts(card(tree, 2019, 1))).toContain(TIMELINE_SAME_YEAR_LOADING_TEXT);
    expect(pictures(card(tree, 2019, 1))).toHaveLength(0);
  });

  it("says \"Couldn't load · Try again\" on the failed person's own card, and lists the rest", async () => {
    const tree = await mount({
      overviewByColumn: { ...threeReady(), 1: failedRead() },
    });

    expect(texts(card(tree, 2019, 1))).toContain(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
    // The others are untouched: their years are still listed and their cards still drawn.
    expect(texts(tree)).toContain('2022');
    expect(pictures(card(tree, 2019, 0))).toHaveLength(1);
    expect(pictures(card(tree, 2019, 2))).toHaveLength(1);
    // And the whole-list failure is not what was shown.
    expect(texts(tree)).not.toContain(TIMELINE_YEARS_LOAD_ERROR_TEXT);
  });

  it('is an empty box with no words where a loaded person simply has nothing saved', async () => {
    const tree = await mount({});

    // 2022 is Nadia's alone; Sami and Yusuf are ready, born, alive, and have nothing in it.
    const quiet = card(tree, 2022, 1);
    expect(quiet).toBeDefined();
    expect(pictures(quiet)).toHaveLength(0);
    expect(texts(quiet)).toEqual([]);
    expect(size(quiet)).toEqual({
      width: YEAR_CARD_WIDTH, height: YEAR_CARD_HEIGHT, flex: undefined,
    });
  });
});

describe('SameYearYears -- the whole list, and what it may say (FR-027)', () => {
  it('says "Try again" for the whole list when the reader\'s own line cannot load (R3)', async () => {
    const onRetry = jest.fn();
    const tree = await mount({
      readerStatus: SameYearStatus.FAILED,
      overviewByColumn: {},
      columns: [],
      onRetry,
    });

    expect(texts(tree)).toContain(TIMELINE_YEARS_LOAD_ERROR_TEXT);
    expect(texts(tree)).not.toContain(TIMELINE_SAME_YEAR_NOTHING_YET_TEXT);

    const button = pressableContaining(tree, /Try again/);
    expect(button).toBeTruthy();
    await act(async () => {
      button.props.onPress();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("the reader's line failing beats anything already listed -- the list is not half-drawn", async () => {
    const tree = await mount({ readerStatus: SameYearStatus.FAILED });

    expect(texts(tree)).toContain(TIMELINE_YEARS_LOAD_ERROR_TEXT);
    expect(texts(tree)).not.toContain('2019');
  });

  it('says "There is nothing yet" only once every shown person has loaded', async () => {
    const empty = { 0: ready(YOU, []), 1: ready(SAMI, []), 2: ready(YUSUF, []) };
    const tree = await mount({ overviewByColumn: empty });

    expect(texts(tree)).toContain(TIMELINE_SAME_YEAR_NOTHING_YET_TEXT);
  });

  it('never says "nothing yet" while one shown person is still loading', async () => {
    const partial = { 0: ready(YOU, []), 1: loadingRead(), 2: ready(YUSUF, []) };
    const tree = await mount({ overviewByColumn: partial });

    expect(texts(tree)).not.toContain(TIMELINE_SAME_YEAR_NOTHING_YET_TEXT);
    expect(tree.root.findAllByType(ActivityIndicator).length).toBeGreaterThan(0);
  });

  it('never says "nothing yet" when one shown person failed and the rest have nothing', async () => {
    const partial = { 0: ready(YOU, []), 1: failedRead(), 2: ready(YUSUF, []) };
    const onRetry = jest.fn();
    const tree = await mount({ overviewByColumn: partial, onRetry });

    expect(texts(tree)).not.toContain(TIMELINE_SAME_YEAR_NOTHING_YET_TEXT);
    expect(texts(tree)).toContain(TIMELINE_YEARS_LOAD_ERROR_TEXT);
  });

  it('a person left out cannot hold "nothing yet" back -- only the chosen ones count', async () => {
    const partial = { 0: ready(YOU, []), 1: loadingRead(), 2: ready(YUSUF, []) };
    const tree = await mount({ overviewByColumn: partial, chosen: [true, false, true] });

    expect(texts(tree)).toContain(TIMELINE_SAME_YEAR_NOTHING_YET_TEXT);
  });
});

describe('SameYearYears -- taps (FR-006)', () => {
  it('tapping a year reports it through onOpenYear, and navigates nothing itself', async () => {
    const onOpenYear = jest.fn();
    const tree = await mount({ onOpenYear });

    await act(async () => {
      pressable(tree, 'same-year-row-2019').props.onPress();
    });
    expect(onOpenYear).toHaveBeenCalledWith(2019);
  });

  // 036 T030: the cards carry no visible name (the rail above does), so this label is the whole
  // of what a reader who cannot see them is told about whose card they are on -- and it names
  // the reader the way every other surface of this feature now does.
  it('tells a screen reader whose card it is, the reader as "You"', async () => {
    const tree = await mount({ onOpenCard: jest.fn() });

    expect(pressable(tree, 'same-year-2019-tap-0').props.accessibilityLabel)
      .toMatch(/^You, 2019/);
    expect(pressable(tree, 'same-year-2019-tap-0').props.accessibilityLabel)
      .not.toContain('Nadia');
    expect(pressable(tree, 'same-year-2019-tap-2').props.accessibilityLabel)
      .toMatch(/^Yusuf, 2019/);
  });

  it('tapping one card reports the year and that card\'s own column through onOpenCard', async () => {
    const onOpenCard = jest.fn();
    const onOpenYear = jest.fn();
    const tree = await mount({ onOpenCard, onOpenYear });

    await act(async () => {
      pressable(tree, 'same-year-2019-tap-2').props.onPress();
    });
    expect(onOpenCard).toHaveBeenCalledWith(2019, 2);
    expect(onOpenYear).not.toHaveBeenCalled();
  });

  it("a failed card's tap is a retry for that one person, not an open", async () => {
    const onRetryPerson = jest.fn();
    const onOpenCard = jest.fn();
    const tree = await mount({
      overviewByColumn: { ...threeReady(), 1: failedRead() },
      onRetryPerson,
      onOpenCard,
    });

    await act(async () => {
      pressable(tree, 'same-year-2019-tap-1').props.onPress();
    });
    expect(onRetryPerson).toHaveBeenCalledWith(1);
    expect(onOpenCard).not.toHaveBeenCalled();
  });

  it("a failed card with no onRetryPerson given falls through to the row rather than going inert", async () => {
    // The trap this pins: wrapping the card in a `Touchable` whose `onPress` calls an absent
    // callback does not "do nothing harmlessly" -- the wrapper *swallows* the touch, so the row's
    // own `onOpenYear` never runs either and the card is completely inert. With no retry to run
    // the card must therefore be drawn bare, exactly as a loading one is.
    const onOpenYear = jest.fn();
    const onOpenCard = jest.fn();
    const tree = await mount({
      overviewByColumn: { ...threeReady(), 1: failedRead() },
      onOpenYear,
      onOpenCard,
      // onRetryPerson deliberately not given.
    });

    // The card itself is still drawn, and still says so.
    expect(card(tree, 2019, 1)).toBeDefined();
    expect(texts(card(tree, 2019, 1))).toContain(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
    // ...but nothing wraps it, so there is nothing to swallow the tap.
    expect(pressable(tree, 'same-year-2019-tap-1')).toBeUndefined();

    // The tap therefore reaches the row, which opens the year for the chosen people.
    await act(async () => {
      pressable(tree, 'same-year-row-2019').props.onPress();
    });
    expect(onOpenYear).toHaveBeenCalledWith(2019);
    expect(onOpenCard).not.toHaveBeenCalled();

    // The other two people's cards are untouched and still tappable in their own right.
    expect(pressable(tree, 'same-year-2019-tap-0')).toBeDefined();
    expect(pressable(tree, 'same-year-2019-tap-2')).toBeDefined();
  });

  it('a card still loading offers no tap of its own, so the row still opens the year', async () => {
    const onOpenCard = jest.fn();
    const tree = await mount({
      overviewByColumn: { ...threeReady(), 1: loadingRead() },
      onOpenCard,
    });

    expect(pressable(tree, 'same-year-2019-tap-1')).toBeUndefined();
  });

  it('the whole-list failure offers no button wired to nothing when there is no onRetry', async () => {
    const tree = await mount({
      readerStatus: SameYearStatus.FAILED, columns: [], overviewByColumn: {},
    });

    expect(texts(tree)).toContain(TIMELINE_YEARS_LOAD_ERROR_TEXT);
    expect(pressableContaining(tree, new RegExp(TIMELINE_RETRY_BUTTON_TEXT))).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T004, FR-005: "a card per chosen person carrying ... that person's year" -- a caller's own
// words for a card's own year, drawn nowhere until a caller asks for it. FR-005 also asks for
// "—" in that same place for a person who has not reached the year or died before it (Acceptance
// Scenarios 3, 4 pair the "—" with the gap words on the very same card), so this is asked for on
// every card -- content or gap alike -- never withheld from a gap card by this file itself.
// ---------------------------------------------------------------------------------------------

function yearBadge(tree, year, column) {
  return one(tree, `same-year-${year}-year-${column}`);
}

describe("SameYearYears -- each card's own year badge (cardYearText)", () => {
  it('draws no badge at all when the caller gives nothing (036 unchanged), content or gap', async () => {
    const tree = await mount({});

    // 2019 is content for all three; none of them carries a badge without `cardYearText`.
    expect(yearBadge(tree, 2019, 0)).toBeUndefined();
    expect(yearBadge(tree, 2019, 1)).toBeUndefined();
    expect(yearBadge(tree, 2019, 2)).toBeUndefined();
    // 1960 is Yusuf's own year; Nadia's card there is a gap ("Not born yet") -- still nothing.
    expect(texts(card(tree, 1960, 0))).toContain(TIMELINE_NOT_BORN_YET_TEXT);
    expect(yearBadge(tree, 1960, 0)).toBeUndefined();
  });

  it("draws the caller's own words on a content card, given this card's own person and year", async () => {
    const cardYearText = jest.fn((who, year) => `${who.name} ${year}`);
    const tree = await mount({ cardYearText });

    expect(texts(yearBadge(tree, 2019, 0))).toContain('Nadia 2019');
    expect(texts(yearBadge(tree, 2019, 1))).toContain('Sami 2019');
    expect(texts(yearBadge(tree, 2019, 2))).toContain('Yusuf 2019');
    expect(cardYearText).toHaveBeenCalledWith(YOU, 2019);
  });

  /**
   * Fix round 1 (review Important): a content-only reading of this callback was tried and
   * dropped, because it left no way for a caller to put "—" on a gap card at all (FR-005,
   * Acceptance Scenarios 3 and 4: "Nadia's part says 'Not 56 yet' *and her year shows as* '—'").
   * So the callback is asked for a gap card exactly as it is for a content one; this is now the
   * test that pins that it fires, not one that pinned the opposite.
   */
  it("invokes the caller for a gap card too, so it can draw FR-005's \"—\" there", async () => {
    const cardYearText = jest.fn((who, year) => (who === YOU ? '—' : undefined));
    const tree = await mount({ cardYearText });

    // 1960 is Yusuf's own year; Nadia is "Not born yet" there -- a gap card.
    expect(texts(card(tree, 1960, 0))).toContain(TIMELINE_NOT_BORN_YET_TEXT);
    expect(texts(yearBadge(tree, 1960, 0))).toContain('—');
    expect(cardYearText).toHaveBeenCalledWith(YOU, 1960);

    // Sami's own gap card at 1960 gets none, because the caller answered nothing for him --
    // proving the component draws exactly what the caller returns, never a word of its own.
    expect(yearBadge(tree, 1960, 1)).toBeUndefined();

    // ...and a content card (Yusuf's own, at 1960) still gets whatever the caller answers there.
    expect(yearBadge(tree, 1960, 2)).toBeUndefined();
  });

  it('answering nothing for one particular card falls back to no badge for that card alone', async () => {
    const cardYearText = jest.fn((who) => (who === YOU ? '2019' : undefined));
    const tree = await mount({ cardYearText });

    expect(texts(yearBadge(tree, 2019, 0))).toContain('2019');
    expect(yearBadge(tree, 2019, 1)).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------
// 094 T014 -- with a variant, every row is the variant's CompareRow, with the row's total and the
// Same year mark; without one, today's tree (everything above).
// ---------------------------------------------------------------------------------------------

describe('SameYearYears with a variant (094 T014)', () => {
  const { TimelineVariantProvider, useTimelineVariant } = require('../../TimelineVariant');
  const { cardLabel } = require('../SameYearYears');

  const seen = [];
  const CompareRow = (props) => {
    seen.push(props);
    return (
      <TouchableOpacity testID={`fake-row-${props.period}`} onPress={() => props.onOpen(props.period)}>
        <Text style={{ color: 'x' }}>{`fake ${props.period}`}</Text>
      </TouchableOpacity>
    );
  };
  const parts = { CompareRow };
  let api;
  const Spy = ({ children }) => {
    api = useTimelineVariant();
    return children;
  };

  const el = (props) => (
    <TimelineVariantProvider parts={parts}>
      <Spy>
        <SameYearYears
          columns={COLUMNS}
          chosen={[true, true, true]}
          only={null}
          overviewByColumn={threeReady()}
          readerStatus={SameYearStatus.READY}
          {...props}
        />
      </Spy>
    </TimelineVariantProvider>
  );

  const settle = async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

  async function mountV(props) {
    let tree;
    await act(async () => {
      tree = create(el(props));
    });
    await settle();
    return tree;
  }

  async function updateV(tree, props) {
    await act(async () => {
      tree.update(el(props));
    });
    await settle();
  }

  /** The latest props each period's row was drawn with. */
  function latest() {
    const byPeriod = {};
    seen.forEach((p) => { byPeriod[p.period] = p; });
    return byPeriod;
  }

  /** 9, 4 and 1 in 2019 -- US2-1's own numbers. */
  function nineFourOne() {
    return {
      0: ready(YOU, [yearRow(2019, 9, [media('n19')])]),
      1: ready(SAMI, [yearRow(2019, 4, [media('s19')])]),
      2: ready(YUSUF, [yearRow(2019, 1, [media('y19')])]),
    };
  }

  beforeEach(() => {
    seen.length = 0;
    api = null;
  });

  it('draws every row through the variant, newest first, with today\'s cards and the flags', async () => {
    const tree = await mountV({});
    expect(byTestId(tree, (id) => id.startsWith('same-year-row-'))).toHaveLength(0);
    const rows = latest();
    expect(Object.keys(rows).map(Number).sort((a, b) => b - a)).toEqual([2022, 2019, 2015, 1960]);
    expect(rows[2022]).toMatchObject({ mode: 'sameYear', isFirst: true, isLast: false, chosen: false });
    expect(rows[1960]).toMatchObject({ isFirst: false, isLast: true });
    expect(rows[2019].cards).toHaveLength(3);
    expect(rows[2019].cards.map((c) => c.count)).toEqual([7, 6, 5]);
    expect(rows[2019].cards[0]).toMatchObject({ column: 0, shown: true, label: 'You' });
    expect(rows[2019].labelFor).toBe(cardLabel);
  });

  it('cardLabel is today\'s label, now exported', () => {
    expect(cardLabel({ label: 'You', count: 7, words: '' }, 2019)).toBe('You, 2019, 7 memories');
    expect(cardLabel({ label: 'Sami', count: 1, words: '' }, 2015)).toBe('Sami, 2015, 1 memory');
  });

  it('totals the row: 9, 4 and 1 make 14 (US2-1)', async () => {
    await mountV({ overviewByColumn: nineFourOne() });
    expect(latest()[2019].total).toBe(14);
  });

  it('leaving a person out blanks their column and the total is the other two (US2-1)', async () => {
    await mountV({ overviewByColumn: nineFourOne(), chosen: [true, false, true] });
    const row = latest()[2019];
    expect(row.total).toBe(10);
    expect(row.cards[1]).toEqual({ column: 1, shown: false });
  });

  it('no total while a chosen person is loading or failed; the total appears once they are ready (US2-2)', async () => {
    const loading = { ...nineFourOne(), 1: loadingRead() };
    const tree = await mountV({ overviewByColumn: loading });
    expect(latest()[2019].total).toBe(null);

    await updateV(tree, { overviewByColumn: { ...nineFourOne(), 1: failedRead() } });
    expect(latest()[2019].total).toBe(null);

    await updateV(tree, { overviewByColumn: nineFourOne() });
    expect(latest()[2019].total).toBe(14);
  });

  it('a person left out who failed holds no total back', async () => {
    await mountV({ overviewByColumn: { ...nineFourOne(), 1: failedRead() }, chosen: [true, false, true] });
    expect(latest()[2019].total).toBe(10);
  });

  it('a tap marks the year, then calls today\'s handlers; the row is drawn chosen', async () => {
    const onOpenYear = jest.fn();
    const onOpenCard = jest.fn();
    const tree = await mountV({ onOpenYear, onOpenCard });
    await act(async () => { pressable(tree, 'fake-row-2015').props.onPress(); });
    expect(onOpenYear).toHaveBeenCalledWith(2015);
    expect(api.lastOpened('sameYear')).toBe(2015);
    expect(latest()[2015].chosen).toBe(true);
    expect(latest()[2019].chosen).toBe(false);

    await act(async () => { latest()[2019].onOpenCard(2019, 1); });
    expect(onOpenCard).toHaveBeenCalledWith(2019, 1);
    expect(api.lastOpened('sameYear')).toBe(2019);
    expect(latest()[2019].chosen).toBe(true);
  });

  it('passes the retry handler through', async () => {
    const onRetryPerson = jest.fn();
    await mountV({ onRetryPerson });
    latest()[2019].onRetryPerson(2);
    expect(onRetryPerson).toHaveBeenCalledWith(2);
  });

  it('keeps the mark when a person is left out, clears it when the people shown change', async () => {
    const tree = await mountV({});
    await act(async () => { api.markOpened('sameYear', 2019); });

    await updateV(tree, { chosen: [true, false, true] });
    expect(api.lastOpened('sameYear')).toBe(2019);
    expect(latest()[2019].chosen).toBe(true);

    const OMAR = person('p4', 'Omar', { birthYear: 1965 });
    await updateV(tree, {
      columns: [YOU, OMAR, YUSUF],
      chosen: [true, false, true],
      overviewByColumn: { ...threeReady(), 1: ready(OMAR, [yearRow(2019, 2)]) },
    });
    expect(api.lastOpened('sameYear')).toBe(null);
  });

  it('keeps today\'s message states under a variant', async () => {
    const failed = await mountV({ readerStatus: SameYearStatus.FAILED, onRetry: jest.fn() });
    expect(texts(failed)).toContain(TIMELINE_YEARS_LOAD_ERROR_TEXT);
    const loading = await mountV({ overviewByColumn: { 0: loadingRead(), 1: loadingRead(), 2: loadingRead() } });
    expect(one(loading, 'same-year-years-loading')).toBeTruthy();
    expect(seen).toHaveLength(0);
  });

  it('without a variant, today\'s rows (no CompareRow)', async () => {
    const tree = await mount({});
    expect(seen).toHaveLength(0);
    expect(one(tree, 'same-year-row-2019')).toBeTruthy();
  });
});
