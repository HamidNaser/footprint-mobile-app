/**
 * 036 T022 -- Same year's open year page, assembled: picking a month from the calendar or from a
 * month heading, the whole year restored, and the sideways swipe to a neighbouring year (FR-021 to
 * FR-024; prototype state `month`).
 *
 * <p>
 * Everything here is driven through `SameYear` itself, never through a mocked child: the whole of
 * this task is <b>wiring</b>, and a stubbed calendar or a stubbed list would pin the wiring against
 * itself. `SameYear` is rendered directly rather than through `TimelineScreen`, as T019's own
 * scroll test already does, for the reason that test gives -- the page's behaviour is the page's,
 * and the screen above it adds nothing to these requirements.
 * </p>
 *
 * <h3>What each group of tests is actually for</h3>
 * <ul>
 *   <li><b>FR-023, the pick.</b> "Picking a month, from the calendar or a month heading, MUST
 *   scroll the list to it and limit the large photo, rows and map to it; the list MUST keep the
 *   whole year." All three halves are asserted at once, because the failure that matters is one of
 *   them happening without the others: a narrowed list (the reader loses the year), or a narrowed
 *   photo area with the list still at the top (the reader cannot see what changed).</li>
 *   <li><b>FR-023, the way back.</b> Both of the two it names -- <b>See whole year</b>, and the
 *   picked month's own heading tapped again.</li>
 *   <li><b>FR-022 through the page.</b> `SameYearCalendar.test.js` already pins that picking a
 *   month of another year calls `openYear(year, { month })` once, and that a pick does <i>not</i>
 *   close the sheet. What that cannot pin is the other half of the same contract: the page is what
 *   must stop rendering it. Both ends are asserted here (Scenario 6).</li>
 *   <li><b>FR-024, the swipe.</b> The gesture rule itself is `tl/timelineSwipe.js`'s and is pinned
 *   in its own tests (and, for Generations, unchanged in `TimelineScreen.moving.test.js`). What is
 *   pinned here is that this page's swipe region exists, is the list region rather than the whole
 *   page, and lands on the same year ‹ › would -- "the previous or next year in which a chosen
 *   person has something" -- opened on its whole year.</li>
 * </ul>
 *
 * <p>
 * `PanResponder.create` is mocked to hand its configuration straight back as `panHandlers`, exactly
 * as `screens/__tests__/TimelineScreen.moving.test.js` does and for the same reason: the real
 * handlers track a touch history this environment cannot fabricate, so the claim and release
 * decisions are called directly with a synthetic gesture state. A finger is not simulated and
 * cannot be -- `plan.md`'s "Not provable by the builder" names the swipe by name.
 * </p>
 */

jest.mock('../../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'viewer-1', name: 'Viewer' }, isAuthenticated: true }),
}));
jest.mock('../../../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(),
  setTimelineMark: jest.fn(),
  clearTimelineMark: jest.fn(),
  hideTrip: jest.fn(),
  unhideTrip: jest.fn(),
  dismissCandidate: jest.fn(),
  restoreCandidate: jest.fn(),
}));
jest.mock('../../../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));
jest.mock('../../../journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) =>
    !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId),
}));
jest.mock('../../../media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});
jest.mock('../../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../../media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { PanResponder, ScrollView, Text } from 'react-native';

jest.spyOn(PanResponder, 'create').mockImplementation((config) => ({ panHandlers: config }));

import SameYear from '../SameYear';
import { getLifeline, getLifelineChain, getLifelineYear } from '../../../../api/LifelineApi';
import { monthKey } from '../../../../utils/calendarModel';
import {
  TIMELINE_MONTH_SHOWN_ABOVE_TEXT,
  TIMELINE_SEE_WHOLE_YEAR_TEXT,
  timelineMonthYearHeadingText,
  timelineWholeOfYearText,
} from '../../timelineWording';

// ---------------------------------------------------------------------------------------------
// Fixtures -- `TimelineScreen.sameYear.test.js`'s own family and its own shared year, trimmed to
// what these requirements need. Each person's one memory of 2019 is in a different month, so
// "which month is the photo area showing?" is answerable from the words alone.
// ---------------------------------------------------------------------------------------------

const MARIA = { personId: 'p1', isSelf: true, name: 'Maria', avatar: null, birthYear: 1985 };
const KARIM = { personId: 'p2', isSelf: false, name: 'Karim', avatar: null, birthYear: 1960 };
const KHALED = { personId: 'p4', isSelf: false, name: 'Khaled', avatar: null, birthYear: 1935 };
const PEOPLE = { p1: MARIA, p2: KARIM, p4: KHALED };

const SHARED_YEAR = 2019;
/** One year each besides the shared one, so the listed years are 2019, 2018 and 2015 -- three,
 * with a gap, which is what FR-024's "the previous year *with something*" is about. */
const OWN_YEAR = { p1: 2019, p2: 2018, p4: 2015 };

const MARCH = 3;
const JUNE = 6;
const OCTOBER = 10;

const photoItem = (id) => ({
  id,
  url: `https://x.test/${id}.jpg`,
  thumbnailUrl: `https://x.test/${id}-t.jpg`,
  kind: 'photo',
});

const MEMORY_OF = {
  p1: {
    entryId: 'm-p1',
    title: 'Maria in March',
    date: '2019-03-04',
    datePrecision: 'day',
    media: [photoItem('m-p1-a')],
  },
  p2: {
    entryId: 'm-p2',
    title: 'Karim in June',
    date: '2019-06-11',
    datePrecision: 'day',
    media: [photoItem('m-p2-a')],
  },
  p4: {
    entryId: 'm-p4',
    title: 'Khaled in October',
    date: '2019-10-20',
    datePrecision: 'day',
    media: [photoItem('m-p4-a')],
  },
};

const yearRow = (year) => ({
  year,
  momentCount: 3,
  isBirthYear: false,
  previewMedia: [{ id: `preview-${year}`, thumbnailUrl: 'https://x.test/a.jpg' }],
  milestones: [],
});

/** Every person's overview: the shared 2019 and their own other year. No `monthCounts` at all --
 * today's server (035 unshipped), where an unknown month is open rather than faded (FR-027). */
function overviewFor(personId) {
  const person = personId === null ? MARIA : PEOPLE[personId];
  const own = OWN_YEAR[person.personId];
  const years = own === SHARED_YEAR ? [yearRow(SHARED_YEAR)] : [yearRow(SHARED_YEAR), yearRow(own)];
  return {
    person,
    years,
    lineage: personId === null ? [MARIA, KARIM, KHALED] : [PEOPLE[personId]],
  };
}

const EMPTY_HIGHLIGHTS = { highlights: [], moreCount: 0, caption: null, gateway: [] };

/** One person's one year, as the server would answer it for either view -- or empty, when they
 * have nothing that year. Named so a test can hand a person a memory in a *second* year. */
function yearPayload(memory, options, key) {
  if (!memory) {
    return options.view === 'all' ? { moments: [], hiddenTrips: [] } : EMPTY_HIGHLIGHTS;
  }
  if (options.view === 'all') return { moments: [memory], hiddenTrips: [] };
  return {
    highlights: [{ kind: 'moment', moment: memory, reason: { kind: 'starred', dismissKey: `${key}-s` } }],
    moreCount: 0,
    caption: null,
    gateway: [],
  };
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
  getLifelineChain.mockReset();
  getLifelineChain.mockResolvedValue(null);
  getLifelineYear.mockReset();
  getLifelineYear.mockImplementation((personId, year, options = {}) => {
    const key = personId ?? 'p1';
    return Promise.resolve(
      yearPayload(year === SHARED_YEAR ? MEMORY_OF[key] : null, options, key),
    );
  });
});

// ---------------------------------------------------------------------------------------------
// Harness.
// ---------------------------------------------------------------------------------------------

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
});

const mounted = [];

afterEach(() => {
  act(() => {
    mounted.forEach((tree) => {
      try {
        tree.unmount();
      } catch {
        /* already gone */
      }
    });
  });
  mounted.length = 0;
  jest.clearAllMocks();
});

async function mountYearPage() {
  let tree;
  await act(async () => { tree = create(<SameYear visible />); });
  mounted.push(tree);
  await flush();
  await flush();
  await press(tree, `same-year-row-${SHARED_YEAR}`);
  return tree;
}

const control = (tree, testID) => tree.root.findAll(
  (node) => node.props?.testID === testID && typeof node.props?.onPress === 'function',
  { deep: false },
)[0];

const node = (tree, testID) => tree.root.findAll(
  (n) => n.props?.testID === testID, { deep: false },
)[0];

const exists = (tree, testID) => node(tree, testID) !== undefined;

async function press(tree, testID) {
  const found = control(tree, testID);
  if (!found) throw new Error(`no control with testID "${testID}"`);
  if (found.props.disabled) throw new Error(`"${testID}" is disabled`);
  await act(async () => { found.props.onPress(); });
  await flush();
  await flush();
}

function textsIn(found) {
  if (!found) return [];
  return found.findAllByType(Text).map((element) => {
    const children = Array.isArray(element.props.children)
      ? element.props.children.flat(3)
      : [element.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const shows = (tree, pattern) => textsIn(tree.root).some((text) => pattern.test(text));

/** The one line the photo area says the shown period on -- "The whole of 2019", or "June 2019". */
const periodShown = (tree) => textsIn(node(tree, 'same-year-photos-period'))[0];

/** Which year the header is on. */
const yearShown = (tree) => textsIn(node(tree, 'same-year-header-year'))[0];

/** Every month heading drawn in the list, in order, as group keys. */
const listedMonths = (tree) => tree.root
  .findAll((n) => typeof n.props?.testID === 'string'
    && /^same-year-list-heading-/.test(n.props.testID), { deep: false })
  .map((n) => n.props.testID.replace('same-year-list-heading-', ''));

/** Reports one month group's own place in the list, the way a native layout pass would. */
function reportMonthLayout(tree, month, y) {
  act(() => {
    node(tree, `same-year-list-group-${month}`).props.onLayout({
      nativeEvent: { layout: { x: 0, y, width: 390, height: 180 } },
    });
  });
}

const monthTile = (month, year) => `calendar-month-tile-${monthKey(year, month)}`;

// ---------------------------------------------------------------------------------------------
// FR-021: the year opens the calendar, and a pick closes it.
// ---------------------------------------------------------------------------------------------

describe('036 T022 (FR-021): the year on the header opens the calendar', () => {
  it('opens the sheet, on the Month view of the open year', async () => {
    const tree = await mountYearPage();
    expect(exists(tree, 'calendar-sheet')).toBe(false);

    await press(tree, 'same-year-header-year');

    expect(exists(tree, 'calendar-sheet')).toBe(true);
    // The twelve months of the year being read, not twelve years -- SC-003 counts the taps.
    expect(exists(tree, monthTile(JUNE, SHARED_YEAR))).toBe(true);
    // Whose calendar it is (FR-007): the shown people's own names.
    expect(textsIn(node(tree, 'calendar-sheet-note'))[0]).toBe('You · Karim · Khaled');
  });

  it('closes on the way out with nothing chosen, leaving the year as it was', async () => {
    const tree = await mountYearPage();
    await press(tree, 'same-year-header-year');

    await press(tree, 'calendar-sheet-close');

    expect(exists(tree, 'calendar-sheet')).toBe(false);
    expect(yearShown(tree)).toBe(String(SHARED_YEAR));
    expect(periodShown(tree)).toBe(timelineWholeOfYearText(SHARED_YEAR));
  });

  it('is not drawn at all on the list of years -- a calendar belongs to an open year', async () => {
    let tree;
    await act(async () => { tree = create(<SameYear visible />); });
    mounted.push(tree);
    await flush();
    await flush();

    expect(exists(tree, 'same-year-years')).toBe(true);
    expect(exists(tree, 'calendar-sheet')).toBe(false);
  });

  it('takes the calendar away again when the year is left (‹ Years)', async () => {
    const tree = await mountYearPage();
    await press(tree, 'same-year-header-year');
    expect(exists(tree, 'calendar-sheet')).toBe(true);

    await press(tree, 'same-year-header-back');

    expect(exists(tree, 'calendar-sheet')).toBe(false);
    expect(exists(tree, 'same-year-years')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-023: picking a month.
// ---------------------------------------------------------------------------------------------

describe('036 T022 (FR-023, User Story 3 Scenario 2): picking a month from the calendar', () => {
  it('limits the photos and rows to it, keeps the whole year listed, and scrolls to it', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mountYearPage();

    // Every month anybody has something in is listed before the pick...
    expect(listedMonths(tree)).toEqual([String(MARCH), String(JUNE), String(OCTOBER)]);
    // ...and the page is showing the whole year.
    expect(periodShown(tree)).toBe(timelineWholeOfYearText(SHARED_YEAR));

    // Where June's heading actually sits, as a native layout pass would report it.
    reportMonthLayout(tree, JUNE, 620);

    await press(tree, 'same-year-header-year');
    scrollTo.mockClear();
    await press(tree, monthTile(JUNE, SHARED_YEAR));

    // The sheet is gone -- it reports a pick and never closes itself, so the page must.
    expect(exists(tree, 'calendar-sheet')).toBe(false);

    // The photo area is June's, and says so ("June 2019" and See whole year).
    expect(periodShown(tree)).toBe(timelineMonthYearHeadingText(JUNE, SHARED_YEAR));
    expect(textsIn(node(tree, 'same-year-see-whole-year'))[0])
      .toBe(TIMELINE_SEE_WHOLE_YEAR_TEXT);

    // The list still holds the whole year, with June marked as the one shown above.
    expect(listedMonths(tree)).toEqual([String(MARCH), String(JUNE), String(OCTOBER)]);
    expect(shows(tree, /Maria in March/)).toBe(true);
    expect(shows(tree, /Khaled in October/)).toBe(true);
    expect(textsIn(node(tree, `same-year-list-above-${JUNE}`))[0])
      .toBe(TIMELINE_MONTH_SHOWN_ABOVE_TEXT);

    // ...and the list has been scrolled to June.
    expect(scrollTo).toHaveBeenCalledWith({ y: 620, animated: true });
    scrollTo.mockRestore();
  });

  it('scrolls to the month once its place is known, when it is not known yet', async () => {
    // The order a reader actually produces on a freshly opened year: the pick arrives before any
    // layout has been reported for that group (a month far enough down the list never having been
    // on screen). The scroll is owed, and paid when the layout lands.
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mountYearPage();

    await press(tree, 'same-year-header-year');
    scrollTo.mockClear();
    await press(tree, monthTile(OCTOBER, SHARED_YEAR));
    expect(scrollTo).not.toHaveBeenCalled();

    reportMonthLayout(tree, OCTOBER, 980);

    expect(scrollTo).toHaveBeenCalledWith({ y: 980, animated: true });
    // ...once, and not again every time that group is laid out afresh.
    scrollTo.mockClear();
    reportMonthLayout(tree, OCTOBER, 980);
    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });

  it('does not scroll the list for a month nobody picked', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mountYearPage();
    scrollTo.mockClear();

    reportMonthLayout(tree, JUNE, 620);
    reportMonthLayout(tree, OCTOBER, 980);

    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });
});

describe('036 T022 (FR-023): picking a month from its own heading', () => {
  it('does the same thing a calendar pick does', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mountYearPage();
    reportMonthLayout(tree, OCTOBER, 910);
    scrollTo.mockClear();

    await press(tree, `same-year-list-month-${OCTOBER}`);

    expect(periodShown(tree)).toBe(timelineMonthYearHeadingText(OCTOBER, SHARED_YEAR));
    expect(listedMonths(tree)).toEqual([String(MARCH), String(JUNE), String(OCTOBER)]);
    expect(scrollTo).toHaveBeenCalledWith({ y: 910, animated: true });
    scrollTo.mockRestore();
  });
});

describe('036 T022 (FR-023, User Story 3 Scenario 3): the whole year restored', () => {
  it('restores it from See whole year', async () => {
    const tree = await mountYearPage();
    await press(tree, `same-year-list-month-${JUNE}`);
    expect(periodShown(tree)).toBe(timelineMonthYearHeadingText(JUNE, SHARED_YEAR));

    await press(tree, 'same-year-see-whole-year');

    expect(periodShown(tree)).toBe(timelineWholeOfYearText(SHARED_YEAR));
    // ...and the way back is gone with the month it undid: there is nothing left to restore.
    expect(exists(tree, 'same-year-see-whole-year')).toBe(false);
  });

  it('restores it from the picked month\'s own heading, tapped again', async () => {
    const tree = await mountYearPage();
    await press(tree, `same-year-list-month-${JUNE}`);

    await press(tree, `same-year-list-month-${JUNE}`);

    expect(periodShown(tree)).toBe(timelineWholeOfYearText(SHARED_YEAR));
    expect(exists(tree, 'same-year-see-whole-year')).toBe(false);
  });

  it('restores it from "The whole of 2019" in the calendar (User Story 3 Scenario 4)', async () => {
    const tree = await mountYearPage();
    await press(tree, `same-year-list-month-${JUNE}`);

    await press(tree, 'same-year-header-year');
    await press(tree, 'same-year-calendar-whole-year');

    expect(exists(tree, 'calendar-sheet')).toBe(false);
    expect(yearShown(tree)).toBe(String(SHARED_YEAR));
    expect(periodShown(tree)).toBe(timelineWholeOfYearText(SHARED_YEAR));
  });

  it('offers no way back to a whole year that is already whole', async () => {
    const tree = await mountYearPage();
    expect(exists(tree, 'same-year-see-whole-year')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-022: a month of another year (Scenario 6).
// ---------------------------------------------------------------------------------------------

describe('036 T022 (FR-022, User Story 3 Scenario 6): a month of another year', () => {
  /** 2019 -> 2015 on the open sheet's Month view: four steps back, Khaled's own year. */
  async function stepBackToKhaledsYear(tree) {
    await press(tree, 'same-year-header-year');
    for (let i = 0; i < 4; i += 1) {
      /* eslint-disable no-await-in-loop */
      await press(tree, 'calendar-prev');
      /* eslint-enable no-await-in-loop */
    }
  }

  it('opens that year and then that month, and closes the sheet', async () => {
    const tree = await mountYearPage();

    await stepBackToKhaledsYear(tree);
    expect(exists(tree, monthTile(2, 2015))).toBe(true);

    await press(tree, monthTile(2, 2015));

    expect(exists(tree, 'calendar-sheet')).toBe(false);
    expect(yearShown(tree)).toBe('2015');
    expect(periodShown(tree)).toBe(timelineMonthYearHeadingText(2, 2015));
    expect(getLifelineYear).toHaveBeenCalledWith('p4', 2015, { view: 'highlights' });
    // The *scroll* half of the same pick -- FR-029's "a different year's list starts at the top"
    // must not fight the month -- is pinned by the test below, which needs a 2015 with something
    // in it to have a group to scroll to at all.
  });

  it('scrolls the new year\'s list to the month, never reusing the year left behind\'s offsets', async () => {
    // Khaled is given a memory in October 2015 as well as October 2019, so both years' lists hold
    // a group under the very same key (10) -- the one arrangement in which a stale offset could be
    // mistaken for the new year's, and so the only one that can prove it is not.
    const KHALED_IN_OCTOBER_2015 = {
      entryId: 'm-p4-2015',
      title: 'Khaled in October 2015',
      date: '2015-10-09',
      datePrecision: 'day',
      media: [photoItem('m-p4-2015-a')],
    };
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      let memory = null;
      if (year === SHARED_YEAR) memory = MEMORY_OF[key];
      else if (year === 2015 && key === 'p4') memory = KHALED_IN_OCTOBER_2015;
      return Promise.resolve(yearPayload(memory, options, key));
    });

    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mountYearPage();

    // Where October's heading sits in *2019*'s list. After the pick below this number belongs to
    // a list that is no longer on screen.
    const STALE_2019_OCTOBER = 300;
    reportMonthLayout(tree, OCTOBER, STALE_2019_OCTOBER);

    await stepBackToKhaledsYear(tree);
    scrollTo.mockClear();
    await press(tree, monthTile(OCTOBER, 2015));

    expect(yearShown(tree)).toBe('2015');
    expect(periodShown(tree)).toBe(timelineMonthYearHeadingText(OCTOBER, 2015));
    // Nothing has been laid out in 2015 yet, so there is nowhere to scroll to and the measurements
    // of the year left behind are not it: scrolling to 300 would land the reader at a place that
    // only ever meant something in 2019's list.
    expect(scrollTo).not.toHaveBeenCalledWith({ y: STALE_2019_OCTOBER, animated: true });

    // 2015's own October now reports itself, and the scroll owed since the pick is paid there.
    reportMonthLayout(tree, OCTOBER, 740);

    expect(scrollTo).toHaveBeenCalledWith({ y: 740, animated: true });
    scrollTo.mockRestore();
  });
});

// ---------------------------------------------------------------------------------------------
// FR-024: the sideways swipe on the list.
// ---------------------------------------------------------------------------------------------

describe('036 T022 (FR-024, User Story 3 Scenario 5): a sideways swipe on the list', () => {
  const swipeRegion = (tree) => node(tree, 'same-year-swipe-region');

  const release = async (tree, gestureState) => {
    await act(async () => {
      swipeRegion(tree).props.onPanResponderRelease({}, gestureState);
    });
    await flush();
    await flush();
  };

  it('claims a clearly sideways drag and leaves a vertical one to the list', async () => {
    const tree = await mountYearPage();
    const claim = (gestureState) =>
      swipeRegion(tree).props.onMoveShouldSetPanResponder({}, gestureState);

    expect(claim({ dx: -80, dy: 4 })).toBe(true);
    expect(claim({ dx: 2, dy: 120 })).toBe(false);
  });

  it('goes to the previous year a chosen person has something in, opened whole', async () => {
    const tree = await mountYearPage();

    // Rightward: back in time. 2018 is Karim's, and the nearest year before 2019 anybody has
    // something in -- `previousYearWithSomething`'s own answer, the very rule ‹ steps by.
    await release(tree, { dx: 90, dy: 4 });

    expect(yearShown(tree)).toBe('2018');
    expect(periodShown(tree)).toBe(timelineWholeOfYearText(2018));
  });

  it('a different year opens on its whole year, even with a month picked of the year left', async () => {
    const tree = await mountYearPage();
    await press(tree, `same-year-list-month-${JUNE}`);
    expect(periodShown(tree)).toBe(timelineMonthYearHeadingText(JUNE, SHARED_YEAR));

    await release(tree, { dx: 90, dy: 4 });

    // FR-024: "A different year MUST open on its whole year unless a month of it was picked" --
    // June was a month of 2019, and no month of 2018 was ever picked.
    expect(yearShown(tree)).toBe('2018');
    expect(periodShown(tree)).toBe(timelineWholeOfYearText(2018));
    expect(exists(tree, 'same-year-see-whole-year')).toBe(false);
  });

  it('does nothing past the oldest year anybody has something in', async () => {
    const tree = await mountYearPage();
    await release(tree, { dx: 90, dy: 4 }); // 2018
    await release(tree, { dx: 90, dy: 4 }); // 2015, the oldest
    expect(yearShown(tree)).toBe('2015');

    await release(tree, { dx: 90, dy: 4 });

    expect(yearShown(tree)).toBe('2015');
  });

  it('goes forward again the other way', async () => {
    const tree = await mountYearPage();
    await release(tree, { dx: 90, dy: 4 });
    expect(yearShown(tree)).toBe('2018');

    await release(tree, { dx: -90, dy: 4 }); // leftward: on towards the present

    expect(yearShown(tree)).toBe(String(SHARED_YEAR));
  });

  it('a wobble that never travelled the step distance changes nothing', async () => {
    const tree = await mountYearPage();

    await release(tree, { dx: 40, dy: 2 });

    expect(yearShown(tree)).toBe(String(SHARED_YEAR));
  });

  it('wraps the list region only -- the header and the photos are outside it', async () => {
    const tree = await mountYearPage();

    // The same structural rule `TimelineScreen.js` keeps for Generations: the photo area's own
    // touches (its ‹ ›, its tiles, full screen) are siblings of the swipe region, not descendants,
    // so the swipe is never even asked about a touch that starts there.
    const region = swipeRegion(tree);
    const within = (testID) => region.findAll((n) => n.props?.testID === testID).length > 0;
    expect(within('same-year-list')).toBe(true);
    expect(within('same-year-photos')).toBe(false);
    expect(within('same-year-header-year')).toBe(false);
    // ...and both are really on the page, so the two assertions above are about placement rather
    // than about something simply not being drawn.
    expect(exists(tree, 'same-year-photos')).toBe(true);
    expect(exists(tree, 'same-year-header-year')).toBe(true);
  });
});
