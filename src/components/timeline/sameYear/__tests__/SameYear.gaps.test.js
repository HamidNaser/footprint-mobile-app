/**
 * 036 T023 -- Same year's gaps, over the whole assembled screen: nothing saved, not born, died
 * (with and without something dated), no birth year, loading, one person failed, "Try again",
 * "There is nothing yet", a 404, a short family line and a year nobody photographed
 * (FR-026, FR-027, FR-030, SC-004; prototype states `not-born`, `died`, `died-dated`, `loading`,
 * `failed`, `nothing`).
 *
 * <p>
 * <b>Everything here is driven through the real `SameYear`</b> -- the whole page, with
 * `useSameYearData`, `useSameYearPlace`, `SameYearYears`, `SameYearPhotos`, `SameYearList`,
 * `SameYearHeader` and `SameYearCalendar` all real, and only the network and the native media
 * components mocked. That is the point of this file: `sameYearModel.gapWording` and its six steps
 * are already pinned at the model level (`sameYearModel.test.js`) and at each component's own level,
 * so a seventh test of the same function would prove nothing new. What has never been checked is
 * whether the <i>four surfaces</i> -- the cards on the list of years, the photo rows, the memory
 * list and the calendar -- all reach the same answer about the same person from the same reads.
 * </p>
 *
 * <h3>Two defects this sweep found, and what pins them</h3>
 * <ul>
 *   <li><b>A row for a whole year said "Nothing saved for The whole of 2022".</b>
 *   `SameYearPhotos.js` handed its footer's own wording (`timelineWholeOfYearText`) to
 *   `gapWording` as the period, so FR-026's "Nothing saved for &lt;period&gt;" came out with the
 *   footer's phrase inside it -- and disagreed with the list beneath it, which says
 *   "Nothing saved for 2022". The approved prototype's own `when()` is the bare year
 *   (`phone.html`: <code>S.month?MN[S.month]+' '+S.year:''+S.year</code>). Pinned by
 *   <i>says "Nothing saved for 2022" ... in the same words the list below uses</i>.</li>
 *   <li><b>A person who was not born yet was shown as having "0 memories".</b> The row's own
 *   subtitle counted the period for every ready person, so the `not-born` state read
 *   "Nadia / 0 memories / Not born yet" -- which is SC-004's "shown as having done nothing" in so
 *   many words, and is not what the approved `not-born` picture shows (the prototype's `sub()`
 *   answers "Not born yet" and no count at all for that case). Pinned by <i>says no count at all
 *   beside a person who was not born yet</i>.</li>
 * </ul>
 *
 * <p>
 * `PanResponder.create` is mocked to hand its configuration back as `panHandlers`, as
 * `SameYear.months.test.js` and `screens/__tests__/TimelineScreen.moving.test.js` both do -- the
 * page builds a responder on every mount and the real one wants a touch history this environment
 * cannot fabricate. `ScrollView.prototype.scrollTo` is stubbed for the same reason that file stubs
 * it: nothing here is about scrolling, and a real call would reach a native view that does not
 * exist.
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
jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});

import SameYear from '../SameYear';
import { getLifeline, getLifelineChain, getLifelineYear } from '../../../../api/LifelineApi';
import { monthKey } from '../../../../utils/calendarModel';
import {
  TIMELINE_NOT_BORN_YET_TEXT,
  TIMELINE_SAME_YEAR_LOADING_TEXT,
  TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT,
  TIMELINE_SAME_YEAR_NOTHING_YET_TEXT,
  TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT,
  timelineDiedInYearText,
  timelineMonthYearHeadingText,
  timelineNothingSavedText,
  timelineWholeOfYearText,
} from '../../timelineWording';

// ---------------------------------------------------------------------------------------------
// The family, and the world their reads are answered from.
// ---------------------------------------------------------------------------------------------
// Three people, chosen so that one screen can hold several of FR-026's six answers at once -- the
// reader born late enough to be unborn in a listed year, and a great-grandmother with a death year
// (`035`'s own field) so that "Died in <year>" is reachable with and without something dated.

const NADIA = { personId: 'p1', isSelf: true, name: 'Nadia', avatar: null, birthYear: 1992 };
const SAMI = { personId: 'p2', isSelf: false, name: 'Sami', avatar: null, birthYear: 1960 };
const HANA = {
  personId: 'p3', isSelf: false, name: 'Hana', avatar: null, birthYear: 1940, deathYear: 2019,
};

/** The column each of them sits in, which is also the order of the line. */
const NADIA_COLUMN = 0;
const SAMI_COLUMN = 1;
const HANA_COLUMN = 2;

const JUNE = 6;
const SEPTEMBER = 9;

const photoItem = (id) => ({
  id,
  url: `https://x.test/${id}.jpg`,
  thumbnailUrl: `https://x.test/${id}-t.jpg`,
  kind: 'photo',
});

/** One memory, with as many photos as asked for (`0` for a memory nobody photographed). */
function memory(entryId, date, title, photos = 1) {
  return {
    entryId,
    title,
    date,
    datePrecision: 'day',
    media: Array.from({ length: photos }, (_, i) => photoItem(`${entryId}-${i}`)),
  };
}

/** One row of an overview's `years`. No `monthCounts` -- today's server, before `035`. */
function yearRow(year, momentCount, withPicture = true) {
  return {
    year,
    momentCount,
    isBirthYear: false,
    previewMedia: withPicture ? [{ id: `pv-${year}`, thumbnailUrl: 'https://x.test/pv.jpg' }] : [],
    milestones: [],
  };
}

/**
 * Everything the two reads answer from, rebuilt for each test so one test's failure cannot leak
 * into the next. `fail` carries one of `'throw'` (a network error), `'null'` (`LifelineApi`'s own
 * 404 answer) or `'hang'` (a read that never lands).
 */
let world;

function resetWorld() {
  world = {
    lineage: [NADIA, SAMI, HANA],
    people: { me: NADIA, p2: SAMI, p3: HANA },
    years: { me: [], p2: [], p3: [] },
    memories: { me: {}, p2: {}, p3: {} },
    overviewFail: {},
    yearFail: {},
    deferred: {},
  };
}

/** A person's overview exactly as the server would answer it. */
function overviewPayload(key) {
  return {
    person: world.people[key],
    years: world.years[key] || [],
    lineage: key === 'me' ? world.lineage : [world.people[key]],
  };
}

function answer(mode, key, payload) {
  if (mode === 'hang') return new Promise(() => {});
  if (mode === 'defer') {
    const pending = {};
    pending.promise = new Promise((resolve, reject) => {
      pending.resolve = resolve;
      pending.reject = reject;
    });
    world.deferred[key] = pending;
    return pending.promise;
  }
  if (mode === 'throw') return Promise.reject(new Error('network'));
  if (mode === 'null') return Promise.resolve(null); // LifelineApi's own 404 answer
  return Promise.resolve(payload);
}

beforeEach(() => {
  resetWorld();
  getLifelineChain.mockReset();
  getLifelineChain.mockResolvedValue(null);

  getLifeline.mockReset();
  getLifeline.mockImplementation((personId) => {
    const key = personId ?? 'me';
    return answer(world.overviewFail[key], `ov:${key}`, overviewPayload(key));
  });

  getLifelineYear.mockReset();
  getLifelineYear.mockImplementation((personId, year, options = {}) => {
    const key = personId ?? 'me';
    const mode = world.yearFail[key] || world.yearFail[`${key}:${year}:${options.view}`];
    const mine = (world.memories[key] || {})[year] || [];
    const payload = options.view === 'all'
      ? { moments: mine, hiddenTrips: [] }
      : {
        highlights: mine.map((m) => ({
          kind: 'moment', moment: m, reason: { kind: 'starred', dismissKey: `${m.entryId}-s` },
        })),
        moreCount: 0,
        caption: null,
        gateway: [],
      };
    return answer(mode, `yr:${key}:${year}:${options.view}`, payload);
  });
});

// ---------------------------------------------------------------------------------------------
// Harness -- `SameYear.months.test.js`'s, which is this directory's own.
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

async function mountYears() {
  let tree;
  await act(async () => { tree = create(<SameYear visible />); });
  mounted.push(tree);
  await flush();
  await flush();
  return tree;
}

async function mountYearPage(year) {
  const tree = await mountYears();
  await press(tree, `same-year-row-${year}`);
  return tree;
}

const control = (tree, testID) => tree.root.findAll(
  (n) => n.props?.testID === testID && typeof n.props?.onPress === 'function',
  { deep: false },
)[0];

const node = (tree, testID) => tree.root.findAll(
  (n) => n.props?.testID === testID, { deep: false },
)[0];

const exists = (tree, testID) => node(tree, testID) !== undefined;

const every = (tree, prefix) => tree.root
  .findAll((n) => typeof n.props?.testID === 'string'
    && n.props.testID.startsWith(prefix), { deep: false });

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

/** Every word drawn anywhere on the page, as one array. */
const allText = (tree) => textsIn(tree.root);
const shows = (tree, pattern) => allText(tree).some((text) => pattern.test(text));

const textOf = (tree, testID) => textsIn(node(tree, testID)).join(' ');

/** The one line the photo area says the shown period on. */
const periodShown = (tree) => textsIn(node(tree, 'same-year-photos-period'))[0];
const yearShown = (tree) => textsIn(node(tree, 'same-year-header-year'))[0];

/** One person's row in the photo area, as its words and its subtitle. */
const rowWords = (tree, column) => textsIn(node(tree, `same-year-photos-words-${column}`))[0];
const rowSubtitle = (tree, column) => textsIn(node(tree, `same-year-photos-face-${column}`));
/** One person's own part of the memory list below. */
const listWords = (tree, column) => textsIn(node(tree, `same-year-list-words-${column}`))[0];

const monthTile = (month, year) => `calendar-month-tile-${monthKey(year, month)}`;

/** Every month tile of the open calendar that is faded (`disabled`), as month numbers. */
function fadedMonths(tree, year) {
  const out = [];
  for (let month = 1; month <= 12; month += 1) {
    const tile = node(tree, monthTile(month, year));
    if (tile && tile.props.disabled) out.push(month);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// 1. "Nothing saved for {period}" (User Story 4 Scenario 1, FR-026).
// ---------------------------------------------------------------------------------------------

describe('036 T023 (FR-026, Scenario 1): a person with genuinely nothing that period', () => {
  /** 2022: Nadia has one memory in June; Sami, who was born in 1960, has nothing at all; Hana
   * died in 2019. One year, three different answers. */
  function nothingFor2022() {
    world.years.me = [yearRow(2022, 1)];
    world.memories.me = { 2022: [memory('n-2022', '2022-06-11', 'Nadia in June')] };
    world.years.p2 = [];
    world.years.p3 = [];
  }

  it('says "Nothing saved for 2022" on the row and in the list, in the same words', async () => {
    nothingFor2022();
    const tree = await mountYearPage(2022);

    // FR-026, and the approved prototype's own `when()`, which is the bare year for a whole year
    // (`phone.html`: `S.month?MN[S.month]+' '+S.year:''+S.year`). Before this task the row said
    // "Nothing saved for The whole of 2022" -- the footer's phrase, smuggled into FR-026's
    // sentence -- while the list below it said "Nothing saved for 2022".
    expect(rowWords(tree, SAMI_COLUMN)).toBe(timelineNothingSavedText('2022'));
    expect(listWords(tree, SAMI_COLUMN)).toBe(timelineNothingSavedText('2022'));
    // The footer itself is untouched: it is the period, not a gap.
    expect(periodShown(tree)).toBe(timelineWholeOfYearText(2022));
  });

  it('words the row for the picked month while the list keeps the year (FR-023)', async () => {
    nothingFor2022();
    const tree = await mountYearPage(2022);

    await press(tree, `same-year-list-month-${JUNE}`);

    // The photo row speaks for the picked month...
    expect(rowWords(tree, SAMI_COLUMN))
      .toBe(timelineNothingSavedText(timelineMonthYearHeadingText(JUNE, 2022)));
    // ...and the list, which keeps the whole year, still words its gap for the year.
    expect(listWords(tree, SAMI_COLUMN)).toBe(timelineNothingSavedText('2022'));
  });

  it('draws an empty box with no words at all on the list of years (owner, 2026-12-04)', async () => {
    nothingFor2022();
    const tree = await mountYears();

    // FR-026 as the owner settled it: a card for a person who simply has nothing saved says
    // nothing -- the "Nothing saved for 2022" sentence belongs to a row, never to a card.
    expect(exists(tree, `same-year-2022-card-${SAMI_COLUMN}`)).toBe(true);
    expect(textsIn(node(tree, `same-year-2022-card-${SAMI_COLUMN}`))).toEqual([]);
    // ...and it is still a slot of its own, so Nadia's card has not moved (FR-004).
    expect(exists(tree, `same-year-2022-card-${NADIA_COLUMN}`)).toBe(true);
    // Hana's card for the same year is a gap with words, which is how we know an empty box is a
    // deliberate answer here rather than a card that failed to draw.
    expect(textOf(tree, `same-year-2022-card-${HANA_COLUMN}`))
      .toBe(timelineDiedInYearText(2019));
  });
});

// ---------------------------------------------------------------------------------------------
// 2. "Not born yet", with no age (User Story 4 Scenario 2, FR-026, FR-009).
// ---------------------------------------------------------------------------------------------

describe('036 T023 (FR-026, Scenario 2): a year before a chosen person was born', () => {
  /** 1960: Sami's own year. Nadia (born 1992) was not born; Hana (born 1940) simply has nothing. */
  function year1960() {
    world.years.p2 = [yearRow(1960, 1)];
    world.memories.p2 = { 1960: [memory('s-1960', '1960-09-02', 'Sami arrives')] };
    world.years.me = [];
    world.years.p3 = [];
  }

  it('says "Not born yet" on the card, the row and the list', async () => {
    year1960();
    const tree = await mountYears();

    expect(textOf(tree, `same-year-1960-card-${NADIA_COLUMN}`)).toBe(TIMELINE_NOT_BORN_YET_TEXT);

    await press(tree, 'same-year-row-1960');

    expect(rowWords(tree, NADIA_COLUMN)).toBe(TIMELINE_NOT_BORN_YET_TEXT);
    expect(listWords(tree, NADIA_COLUMN)).toBe(TIMELINE_NOT_BORN_YET_TEXT);
  });

  it('shows no age anywhere beside them (FR-009)', async () => {
    year1960();
    const tree = await mountYearPage(1960);

    // "No age MUST show for a year before the birth year" -- not "age -32", and not "age 0".
    expect(rowSubtitle(tree, NADIA_COLUMN).join(' ')).not.toMatch(/age/);
    expect(shows(tree, /age -/)).toBe(false);
    // Sami, who was born that year, is the control: he gets no age either (nobody says "age 0"),
    // but Hana, who was twenty, does.
    expect(rowSubtitle(tree, HANA_COLUMN).join(' ')).toMatch(/age 20/);
  });

  it('says no count at all beside a person who was not born yet (SC-004)', async () => {
    year1960();
    const tree = await mountYearPage(1960);

    // SC-004: "No relative who was not born ... is ever shown as having done nothing." Before this
    // task the row read "Nadia / 0 memories / Not born yet" -- the count is exactly that sentence.
    // The approved `not-born` state draws no count beside such a person at all
    // (`phone.html`'s own `sub()`: `S.year<P[k].born?'Not born yet':...`).
    expect(rowSubtitle(tree, NADIA_COLUMN).join(' ')).not.toMatch(/memor/);
    // Hana, who was alive and simply has nothing, does still say "0 memories" -- that is the
    // approved `died`/`no-photos` behaviour and is deliberately unchanged.
    expect(rowSubtitle(tree, HANA_COLUMN).join(' ')).toMatch(/0 memories/);
  });
});

// ---------------------------------------------------------------------------------------------
// 3 and 4. "Died in {year}" -- without, and with, something dated that year
// (User Story 4 Scenarios 3 and 4, FR-005, FR-026).
// ---------------------------------------------------------------------------------------------

describe('036 T023 (FR-026, Scenario 3): a year after a death, with nothing dated then', () => {
  function year2022() {
    world.years.me = [yearRow(2022, 1)];
    world.memories.me = { 2022: [memory('n-2022', '2022-06-11', 'Nadia in June')] };
    world.years.p3 = [];
  }

  it('says "Died in 2019" on the card, the row and the list', async () => {
    year2022();
    const tree = await mountYears();

    expect(textOf(tree, `same-year-2022-card-${HANA_COLUMN}`)).toBe(timelineDiedInYearText(2019));

    await press(tree, 'same-year-row-2022');

    expect(rowWords(tree, HANA_COLUMN)).toBe(timelineDiedInYearText(2019));
    expect(listWords(tree, HANA_COLUMN)).toBe(timelineDiedInYearText(2019));
    // ...and never "Nothing saved", which is the answer the step below it would have given. Said
    // of her own two parts rather than of the whole page, because Sami -- who is alive and simply
    // has nothing that year -- correctly does say it.
    expect(rowWords(tree, HANA_COLUMN)).not.toMatch(/Nothing saved/);
    expect(listWords(tree, HANA_COLUMN)).not.toMatch(/Nothing saved/);
    expect(rowWords(tree, SAMI_COLUMN)).toBe(timelineNothingSavedText('2022'));
    // SC-004's other half, distinct from the not-born case above: a person who has died still
    // shows a count, even "0" -- the approved `died` state draws "82 · 0" beside "Died in 2019"
    // (`phone-died.png`). `describeRow`'s subtitle line withholds the count only for
    // `gap.kind === NOT_BORN`; a died person must still get one.
    expect(rowSubtitle(tree, HANA_COLUMN).join(' ')).toMatch(/0 memories/);
  });

  it('shows her normally in the year she died, with an age (gapWording step 5 is "after")', async () => {
    world.years.me = [yearRow(2019, 1)];
    world.memories.me = { 2019: [memory('n-2019', '2019-06-11', 'Nadia in June')] };
    world.years.p3 = [yearRow(2019, 1)];
    world.memories.p3 = { 2019: [memory('h-2019', '2019-09-02', 'Hana in September')] };
    const tree = await mountYearPage(2019);

    expect(exists(tree, `same-year-photos-died-${HANA_COLUMN}`)).toBe(false);
    expect(shows(tree, /Hana in September/)).toBe(true);
    expect(rowSubtitle(tree, HANA_COLUMN).join(' ')).toMatch(/age 79/);
  });
});

describe('036 T023 (FR-005, Scenario 4): a year after a death with something dated then', () => {
  /** 2022, with Hana carrying one photographed memory of September 2022. */
  function dated2022() {
    world.years.me = [yearRow(2022, 1)];
    world.memories.me = { 2022: [memory('n-2022', '2022-06-11', 'Nadia in June')] };
    world.years.p3 = [yearRow(2022, 1)];
    world.memories.p3 = { 2022: [memory('h-2022', '2022-09-02', 'Her letters, found')] };
  }

  it('shows the content, and says "Died in 2019" beside it on the row', async () => {
    dated2022();
    const tree = await mountYearPage(2022);

    // Step 3 beats step 5: the content shows.
    expect(exists(tree, `same-year-photos-strip-${HANA_COLUMN}`)).toBe(true);
    expect(shows(tree, /Her letters, found/)).toBe(true);
    // ...and the note goes *beside* it, which is the half of Scenario 4 that only the assembled
    // row can prove: both the strip and the note are drawn, in the same row.
    expect(textOf(tree, `same-year-photos-died-${HANA_COLUMN}`))
      .toBe(timelineDiedInYearText(2019));
    // It is never the row's own words, which would have replaced the photos with it.
    expect(exists(tree, `same-year-photos-words-${HANA_COLUMN}`)).toBe(false);
  });

  it('says it beside her memories in the list too, and still lists them', async () => {
    dated2022();
    const tree = await mountYearPage(2022);

    expect(textOf(tree, `same-year-list-died-${HANA_COLUMN}`)).toBe(timelineDiedInYearText(2019));
    // The list's own gap words are empty for a person who has something -- the note is all there
    // is, and her September group is listed as anybody else's would be.
    expect(exists(tree, `same-year-list-words-${HANA_COLUMN}`)).toBe(false);
    expect(exists(tree, `same-year-list-heading-${SEPTEMBER}`)).toBe(true);
  });

  it('draws her card as her year, not as a gap, on the list of years', async () => {
    dated2022();
    const tree = await mountYears();

    // FR-005 through the card: a year after a death that holds something is that year's picture
    // and count, never an empty box with "Died in 2019" where the content should be.
    expect(exists(tree, `same-year-2022-picture-${HANA_COLUMN}`)).toBe(true);
    expect(textOf(tree, `same-year-2022-count-${HANA_COLUMN}`)).toBe('1');
  });
});

// ---------------------------------------------------------------------------------------------
// 5. No birth year at all (spec Edge Cases).
// ---------------------------------------------------------------------------------------------

describe('036 T023 (FR-026, Edge Case): a person with no birth year', () => {
  /** The backend's own "unknown" is `0`, so both shapes are worth exercising: Sami carries `0`
   * and Hana carries no field at all. */
  function noBirthYears() {
    world.people.p2 = { ...SAMI, birthYear: 0 };
    world.people.p3 = { personId: 'p3', isSelf: false, name: 'Hana', avatar: null };
    world.lineage = [NADIA, world.people.p2, world.people.p3];
    world.years.me = [yearRow(1800, 1)];
    world.memories.me = { 1800: [memory('n-1800', '1800-06-11', 'A very old photograph')] };
    world.years.p2 = [];
    world.years.p3 = [];
  }

  it('never says "Not born yet" and never shows an age, however old the year', async () => {
    noBirthYears();
    const tree = await mountYearPage(1800);

    // Step 4 cannot match without a birth year, so step 6 answers instead -- and no age is
    // invented from a year the app does not have.
    expect(rowWords(tree, SAMI_COLUMN)).toBe(timelineNothingSavedText('1800'));
    expect(rowWords(tree, HANA_COLUMN)).toBe(timelineNothingSavedText('1800'));
    expect(shows(tree, new RegExp(TIMELINE_NOT_BORN_YET_TEXT))).toBe(false);
    expect(rowSubtitle(tree, SAMI_COLUMN).join(' ')).not.toMatch(/age/);
    expect(rowSubtitle(tree, HANA_COLUMN).join(' ')).not.toMatch(/age/);
    // Nadia, who has a birth year, is the control: 1800 really is before it.
    expect(rowWords(tree, NADIA_COLUMN)).toBeUndefined();
  });

  it('still says "Died in {year}" for a death year with no birth year beside it', async () => {
    noBirthYears();
    world.people.p3 = {
      personId: 'p3', isSelf: false, name: 'Hana', avatar: null, deathYear: 1799,
    };
    world.lineage = [NADIA, world.people.p2, world.people.p3];
    const tree = await mountYearPage(1800);

    // Step 5 asks nothing about a birth year (spec Edge Cases).
    expect(rowWords(tree, HANA_COLUMN)).toBe(timelineDiedInYearText(1799));
  });
});

// ---------------------------------------------------------------------------------------------
// 6. Still loading (FR-027).
// ---------------------------------------------------------------------------------------------

describe('036 T023 (FR-027, prototype `loading`): a person still loading', () => {
  function samiStillLoading() {
    world.overviewFail.p2 = 'hang';
    world.yearFail.p2 = 'hang';
    world.years.me = [yearRow(2019, 1)];
    world.memories.me = { 2019: [memory('n-2019', '2019-06-11', 'Nadia in June')] };
    world.years.p3 = [yearRow(2019, 1)];
    world.memories.p3 = { 2019: [memory('h-2019', '2019-09-02', 'Hana in September')] };
  }

  it('says so on the card, the row and the list -- never an empty slot', async () => {
    samiStillLoading();
    const tree = await mountYears();

    expect(textOf(tree, `same-year-2019-card-${SAMI_COLUMN}`))
      .toBe(TIMELINE_SAME_YEAR_LOADING_TEXT);
    // ...while the other two draw their years normally.
    expect(exists(tree, `same-year-2019-picture-${NADIA_COLUMN}`)).toBe(true);
    expect(exists(tree, `same-year-2019-picture-${HANA_COLUMN}`)).toBe(true);

    await press(tree, 'same-year-row-2019');

    expect(rowWords(tree, SAMI_COLUMN)).toBe(TIMELINE_SAME_YEAR_LOADING_TEXT);
    expect(listWords(tree, SAMI_COLUMN)).toBe(TIMELINE_SAME_YEAR_LOADING_TEXT);
    // Never "0 memories" beside "Loading…", which is FR-027's "drawn as empty" in miniature.
    expect(rowSubtitle(tree, SAMI_COLUMN).join(' ')).not.toMatch(/memor/);
    // ...and never "Nothing saved", which is the answer a loading person must never get.
    expect(shows(tree, /Nothing saved/)).toBe(false);
  });

  it('fades nothing in the calendar while they are loading', async () => {
    samiStillLoading();
    const tree = await mountYearPage(2019);

    await press(tree, 'same-year-header-year');

    // FR-027: "A failed or still-loading person MUST NOT be drawn as empty anywhere: the list of
    // years, the year page **or the calendar**." A month Sami might have something in is not
    // known to be empty, so none of the twelve is faded.
    expect(fadedMonths(tree, 2019)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// 7. One failed beside two loaded, on all four surfaces (User Story 4 Scenario 5, FR-027).
// ---------------------------------------------------------------------------------------------

describe('036 T023 (FR-027, Scenario 5, prototype `failed`): one person failed', () => {
  function samiFailed() {
    world.overviewFail.p2 = 'throw';
    world.yearFail.p2 = 'throw';
    world.years.me = [yearRow(2019, 2)];
    world.memories.me = { 2019: [memory('n-2019', '2019-06-11', 'Nadia in June')] };
    world.years.p3 = [yearRow(2019, 1)];
    world.memories.p3 = { 2019: [memory('h-2019', '2019-09-02', 'Hana in September')] };
  }

  it('says "Couldn\'t load · Try again" on his card, and draws the others normally', async () => {
    samiFailed();
    const tree = await mountYears();

    expect(textOf(tree, `same-year-2019-card-${SAMI_COLUMN}`))
      .toBe(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
    expect(exists(tree, `same-year-2019-picture-${NADIA_COLUMN}`)).toBe(true);
    expect(exists(tree, `same-year-2019-picture-${HANA_COLUMN}`)).toBe(true);
    // His card is a retry, not an open -- and the whole list is still a list, not the
    // whole-screen failure, because the other two have years to show (R3's own distinction).
    expect(exists(tree, `same-year-2019-tap-${SAMI_COLUMN}`)).toBe(true);
    expect(exists(tree, 'same-year-years-error')).toBe(false);
  });

  it('says it on his row and in the list, with the other two drawn normally', async () => {
    samiFailed();
    const tree = await mountYearPage(2019);

    expect(rowWords(tree, SAMI_COLUMN)).toBe(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
    expect(listWords(tree, SAMI_COLUMN)).toBe(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
    // The words themselves are the retry, on both surfaces (FR-026: it is one phrase).
    expect(exists(tree, `same-year-photos-retry-${SAMI_COLUMN}`)).toBe(true);
    expect(exists(tree, `same-year-list-retry-${SAMI_COLUMN}`)).toBe(true);

    // The other two show normally: their photos, their memories, and no gap words of their own.
    expect(exists(tree, `same-year-photos-strip-${NADIA_COLUMN}`)).toBe(true);
    expect(exists(tree, `same-year-photos-strip-${HANA_COLUMN}`)).toBe(true);
    expect(exists(tree, `same-year-list-words-${NADIA_COLUMN}`)).toBe(false);
    expect(exists(tree, `same-year-list-words-${HANA_COLUMN}`)).toBe(false);
    expect(shows(tree, /Nadia in June/)).toBe(true);
    expect(shows(tree, /Hana in September/)).toBe(true);
    // Nothing of his is drawn as empty: no strip, and no count beside the error.
    expect(exists(tree, `same-year-photos-strip-${SAMI_COLUMN}`)).toBe(false);
    expect(rowSubtitle(tree, SAMI_COLUMN).join(' ')).not.toMatch(/memor/);
  });

  it('fades nothing in the calendar, and still counts the two who landed', async () => {
    samiFailed();
    const tree = await mountYearPage(2019);

    await press(tree, 'same-year-header-year');

    expect(fadedMonths(tree, 2019)).toEqual([]);
    // The counts are the two ready people's own (2 + 1), which is what makes "nothing faded"
    // a statement about Sami rather than about a calendar that knows nothing at all.
    await press(tree, 'calendar-view-year');
    expect(textOf(tree, 'calendar-year-tile-2019')).toBe('2019 3');
  });
});

// ---------------------------------------------------------------------------------------------
// 8. "Try again", and the year and month staying (User Story 4 Scenario 6).
// ---------------------------------------------------------------------------------------------

describe('036 T023 (Scenario 6): Try again fills them in, and the place is kept', () => {
  it('fills his part in without moving the open year or the picked month', async () => {
    world.overviewFail.p2 = 'throw';
    world.years.me = [yearRow(2019, 1)];
    world.memories.me = { 2019: [memory('n-2019', '2019-06-11', 'Nadia in June')] };
    world.years.p2 = [yearRow(2019, 2)];
    world.memories.p2 = {
      2019: [
        memory('s-2019-06', '2019-06-05', 'Sami in June'),
        memory('s-2019-09', '2019-09-02', 'Sami in September'),
      ],
    };
    world.years.p3 = [];

    const tree = await mountYearPage(2019);
    await press(tree, `same-year-list-month-${JUNE}`);
    expect(rowWords(tree, SAMI_COLUMN)).toBe(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
    expect(periodShown(tree)).toBe(timelineMonthYearHeadingText(JUNE, 2019));

    // The network comes back, and the reader presses the words.
    world.overviewFail.p2 = undefined;
    await press(tree, `same-year-photos-retry-${SAMI_COLUMN}`);

    // His part fills in -- his June photos in the row above, and the whole of his year in the
    // list below, which FR-023 keeps on the year whatever month is picked.
    expect(exists(tree, `same-year-photos-words-${SAMI_COLUMN}`)).toBe(false);
    expect(exists(tree, `same-year-photos-strip-${SAMI_COLUMN}`)).toBe(true);
    expect(shows(tree, /Sami in June/)).toBe(true);
    expect(shows(tree, /Sami in September/)).toBe(true);
    expect(exists(tree, `same-year-list-heading-${SEPTEMBER}`)).toBe(true);
    // ...and the chosen year and month stay exactly where they were (FR-029).
    expect(yearShown(tree)).toBe('2019');
    expect(periodShown(tree)).toBe(timelineMonthYearHeadingText(JUNE, 2019));
  });

  it('re-reads only that person, from the card on the list of years too', async () => {
    world.overviewFail.p2 = 'throw';
    world.years.me = [yearRow(2019, 1)];
    world.memories.me = { 2019: [memory('n-2019', '2019-06-11', 'Nadia in June')] };
    world.years.p2 = [yearRow(2019, 1)];

    const tree = await mountYears();
    expect(textOf(tree, `same-year-2019-card-${SAMI_COLUMN}`))
      .toBe(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);

    world.overviewFail.p2 = undefined;
    getLifeline.mockClear();
    await press(tree, `same-year-2019-tap-${SAMI_COLUMN}`);

    // Only his overview is read again -- "try again for Sami" reaches Sami and nobody else.
    expect(getLifeline.mock.calls.map((call) => call[0])).toEqual(['p2']);
    expect(exists(tree, `same-year-2019-picture-${SAMI_COLUMN}`)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// 9. "There is nothing yet", only when every chosen person has loaded (FR-027).
// ---------------------------------------------------------------------------------------------

describe('036 T023 (FR-027, prototype `nothing`): "There is nothing yet"', () => {
  it('is withheld while one of them is still loading, and said once they land', async () => {
    // Nobody has a year. Hana's overview is deferred, so the list of years is empty for two
    // different reasons at once -- and only one of them is "there is nothing".
    world.overviewFail.p3 = 'defer';

    const tree = await mountYears();

    expect(exists(tree, 'same-year-years-empty')).toBe(false);
    expect(exists(tree, 'same-year-years-loading')).toBe(true);
    expect(shows(tree, new RegExp(TIMELINE_SAME_YEAR_NOTHING_YET_TEXT))).toBe(false);

    await act(async () => { world.deferred['ov:p3'].resolve(overviewPayload('p3')); });
    await flush();
    await flush();

    expect(exists(tree, 'same-year-years-empty')).toBe(true);
    expect(textOf(tree, 'same-year-years-empty')).toBe(TIMELINE_SAME_YEAR_NOTHING_YET_TEXT);
  });

  it('is withheld, as a failure rather than a spinner, while one of them failed', async () => {
    world.overviewFail.p3 = 'throw';

    const tree = await mountYears();

    // A spinner that will never resolve is the worse of the two answers, and an empty list after
    // a failure is exactly what SC-004 forbids -- so the list says it could not load.
    expect(exists(tree, 'same-year-years-empty')).toBe(false);
    expect(exists(tree, 'same-year-years-loading')).toBe(false);
    expect(exists(tree, 'same-year-years-error')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// 10. A 404 taking that person's content with it (FR-030).
// ---------------------------------------------------------------------------------------------

describe('036 T023 (FR-030): a 404 on one read fails that whole person', () => {
  it('removes her content and says why -- never "nothing saved", never a spinner', async () => {
    // Everything of Hana's reads normally until the year is opened, at which point `view=all`
    // answers "not there" -- which on Same Year means "you may no longer see this person".
    world.years.me = [yearRow(2019, 1)];
    world.memories.me = { 2019: [memory('n-2019', '2019-06-11', 'Nadia in June')] };
    world.years.p3 = [yearRow(2019, 1)];
    world.memories.p3 = { 2019: [memory('h-2019', '2019-09-02', 'Hana in September')] };
    world.yearFail['p3:2019:all'] = 'null';

    const tree = await mountYearPage(2019);

    // Her content is gone -- including the `highlights` read, which succeeded.
    expect(shows(tree, /Hana in September/)).toBe(false);
    expect(exists(tree, `same-year-photos-strip-${HANA_COLUMN}`)).toBe(false);
    expect(exists(tree, `same-year-list-heading-${SEPTEMBER}`)).toBe(false);
    // ...and the page says which of the three things that means, on both surfaces.
    expect(rowWords(tree, HANA_COLUMN)).toBe(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
    expect(listWords(tree, HANA_COLUMN)).toBe(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
    // Nadia is untouched: a fail-closed drop is scoped to the person it is about.
    expect(shows(tree, /Nadia in June/)).toBe(true);
  });

  it('takes her list of years with it (R2: it drops anything cached for that person)', async () => {
    world.years.me = [yearRow(2019, 1)];
    world.memories.me = { 2019: [memory('n-2019', '2019-06-11', 'Nadia in June')] };
    world.years.p3 = [yearRow(2019, 1), yearRow(2015, 1)];
    world.memories.p3 = { 2019: [memory('h-2019', '2019-09-02', 'Hana in September')] };
    world.yearFail['p3:2019:all'] = 'null';

    const tree = await mountYearPage(2019);
    await press(tree, 'same-year-header-back');

    // 2015 was listed only on her say-so, and her overview is no longer evidence of anything.
    expect(exists(tree, 'same-year-row-2015')).toBe(false);
    expect(exists(tree, 'same-year-row-2019')).toBe(true);
    // Her card says so rather than being an empty box, which would read as "she has nothing".
    expect(textOf(tree, `same-year-2019-card-${HANA_COLUMN}`))
      .toBe(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
  });
});

// ---------------------------------------------------------------------------------------------
// 11. Fewer than three people (spec Edge Cases).
// ---------------------------------------------------------------------------------------------

describe('036 T023 (Edge Case): a family line shorter than three', () => {
  it('keeps the third column empty, and never treats it as a person', async () => {
    world.lineage = [NADIA, SAMI];
    world.years.me = [yearRow(2019, 1)];
    world.memories.me = { 2019: [memory('n-2019', '2019-06-11', 'Nadia in June')] };
    world.years.p2 = [];

    const tree = await mountYears();

    // The slot is there, at a card's own size (FR-004), and holds nothing at all.
    expect(exists(tree, `same-year-2019-slot-${HANA_COLUMN}`)).toBe(true);
    expect(exists(tree, `same-year-2019-card-${HANA_COLUMN}`)).toBe(false);
    // A column holding nobody reads as "loading" inside the hook, which must never reach the
    // screen as a third person perpetually loading.
    expect(shows(tree, new RegExp(TIMELINE_SAME_YEAR_LOADING_TEXT))).toBe(false);
    // ...and nobody's overview was read for it.
    expect(getLifeline.mock.calls.map((call) => call[0]).sort()).toEqual([null, 'p2']);

    await press(tree, 'same-year-row-2019');

    // Two rows in the photo area, two people in the list, and no third of either.
    expect(every(tree, 'same-year-photos-row-').map((n) => n.props.testID))
      .toEqual(['same-year-photos-row-0', 'same-year-photos-row-1']);
    expect(exists(tree, `same-year-photos-words-${HANA_COLUMN}`)).toBe(false);
    expect(exists(tree, `same-year-list-words-${HANA_COLUMN}`)).toBe(false);
    // Sami, who is really there and really has nothing, still says so.
    expect(rowWords(tree, SAMI_COLUMN)).toBe(timelineNothingSavedText('2019'));
  });

  it('says "There is nothing yet" for a line of one with nothing (FR-027)', async () => {
    world.lineage = [NADIA];

    const tree = await mountYears();

    // The two empty columns are not people, so they cannot hold the message back for ever.
    expect(textOf(tree, 'same-year-years-empty')).toBe(TIMELINE_SAME_YEAR_NOTHING_YET_TEXT);
  });

  it('opens a year for a line of one without a crash', async () => {
    world.lineage = [NADIA];
    world.years.me = [yearRow(2019, 1)];
    world.memories.me = { 2019: [memory('n-2019', '2019-06-11', 'Nadia in June')] };

    const tree = await mountYearPage(2019);

    expect(yearShown(tree)).toBe('2019');
    expect(every(tree, 'same-year-photos-row-').length).toBe(1);
    expect(shows(tree, /Nadia in June/)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// 12. A year nobody photographed (FR-026's "Someone with memories but no photos ... MUST say so").
// ---------------------------------------------------------------------------------------------

describe('036 T023 (FR-026, prototype `no-photos`): nobody with a photo', () => {
  function unphotographed2019() {
    world.years.me = [yearRow(2019, 1, false)];
    world.memories.me = { 2019: [memory('n-2019', '2019-06-11', 'A quiet June', 0)] };
    world.years.p2 = [yearRow(2019, 1, false)];
    world.memories.p2 = { 2019: [memory('s-2019', '2019-09-02', 'A quiet September', 0)] };
    world.years.p3 = [];
  }

  it('says so in the large photo area rather than leaving it blank', async () => {
    unphotographed2019();
    const tree = await mountYearPage(2019);

    // There is no photo to show...
    expect(exists(tree, 'same-year-photos-current')).toBe(false);
    expect(exists(tree, 'same-year-photos-position')).toBe(false);
    // ...and the large area says why, in the words FR-026 binds, rather than being an empty box
    // with no explanation. The area still belongs to somebody, and says whose it is (SC-001).
    expect(textOf(tree, 'same-year-photos-caption')).toBe(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
    // 036 T030: Nadia is the reader, so the badge says "You" -- the approved `no-photos` state's
    // own badge. "N" beside it is her avatar's initial, which still comes from her real name.
    expect(textOf(tree, 'same-year-photos-owner')).toMatch(/You/);
  });

  it('says so on every row that has memories and no photos, and lists the memories', async () => {
    unphotographed2019();
    const tree = await mountYearPage(2019);

    expect(rowWords(tree, NADIA_COLUMN)).toBe(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
    expect(rowWords(tree, SAMI_COLUMN)).toBe(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
    // The memories themselves are still listed (FR-018's own "and the memory is listed").
    expect(shows(tree, /A quiet June/)).toBe(true);
    expect(shows(tree, /A quiet September/)).toBe(true);
    // The no-photos note is a row's, never a list gap: the list has their memories to show.
    expect(exists(tree, `same-year-list-words-${NADIA_COLUMN}`)).toBe(false);
    // Hana, who has nothing at all that year, gets the other answer entirely.
    expect(rowWords(tree, HANA_COLUMN)).toBe(timelineNothingSavedText('2019'));
  });
});
