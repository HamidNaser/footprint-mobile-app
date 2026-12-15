/**
 * 036 fix round 1 (final whole-branch review, Important) -- <b>the first ‹ or › after a year or
 * month change moves the photo actually on screen.</b>
 *
 * <p>
 * The defect this file exists for was invisible to every per-task test, and the reason is worth
 * stating: each layer's own fallback was correct <i>alone</i>. The page keeps the reader's
 * selection across a year change on purpose (FR-029 -- a different year is not a different
 * reader), `selectedMedia` draws the first item for a key that matches nothing so the large photo
 * can never be blank, and `stepSelection` used to land on that same first item for the same stale
 * key. Put together, the first press wrote the key of the photo already on screen: nothing moved,
 * and the display only began to move on the <b>second</b> press. FR-010 asks for ‹ › that work,
 * and "step a year, then step a photo" is an ordinary path, not an edge case.
 * </p>
 *
 * <p>
 * So every assertion here is about <b>what is drawn</b> -- the large photo's own media id and the
 * "n of m" position line -- never about a key inside the selection. A test that watched the key
 * would have passed against the defect, because the key did change; what did not change was the
 * picture. Both halves of the fix are exercised together through `SameYear` itself, for the reason
 * `SameYear.months.test.js` gives: the failure lives in the seam between the page, the photo area
 * and the model, and a stubbed child would pin the seam against itself.
 * </p>
 *
 * <p>
 * The two routes that part the period from the stored key are both covered -- a <b>year</b> change
 * (the header's ‹) and a <b>month</b> change (a month picked in the calendar whose photos do not
 * include the one held) -- plus the plain case, so the fix cannot have been bought by breaking
 * ordinary stepping.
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
import { PanResponder, Text } from 'react-native';

jest.spyOn(PanResponder, 'create').mockImplementation((config) => ({ panHandlers: config }));

import SameYear from '../SameYear';
import { getLifeline, getLifelineChain, getLifelineYear } from '../../../../api/LifelineApi';
import { monthKey } from '../../../../utils/calendarModel';

// ---------------------------------------------------------------------------------------------
// Fixtures -- `SameYear.months.test.js`'s own family, with the reader given several photos in
// each of two years and in each of two months, which is the one thing these requirements need
// that the other integration fixtures do not have.
// ---------------------------------------------------------------------------------------------

const MARIA = { personId: 'p1', isSelf: true, name: 'Maria', avatar: null, birthYear: 1985 };
const KARIM = { personId: 'p2', isSelf: false, name: 'Karim', avatar: null, birthYear: 1960 };
const KHALED = { personId: 'p4', isSelf: false, name: 'Khaled', avatar: null, birthYear: 1935 };
const PEOPLE = { p1: MARIA, p2: KARIM, p4: KHALED };

const THIS_YEAR = 2019;
const LAST_YEAR = 2018;
const MARCH = 3;
const JUNE = 6;

const photoItem = (id) => ({
  id,
  url: `https://x.test/${id}.jpg`,
  thumbnailUrl: `https://x.test/${id}-t.jpg`,
  kind: 'photo',
});

/** One memory carrying three photos, so there is somewhere for a step to go. */
const memoryOf = (entryId, title, date, ids) => ({
  entryId,
  title,
  date,
  datePrecision: 'day',
  media: ids.map(photoItem),
});

/** The reader's 2019: two months, three photos each -- so the whole year holds six in FR-009's
 * order (March before June), and a picked month holds only its own three. */
const MARIA_2019 = [
  memoryOf('m-mar', 'Maria in March', '2019-03-04', ['mar-1', 'mar-2', 'mar-3']),
  memoryOf('m-jun', 'Maria in June', '2019-06-11', ['jun-1', 'jun-2', 'jun-3']),
];
/** And her 2018, whose photos share no id with 2019's -- which is what makes a key held across
 * the year change provably stale. */
const MARIA_2018 = [
  memoryOf('m-sep', 'Maria in September', '2018-09-09', ['sep-1', 'sep-2', 'sep-3']),
];

const yearRow = (year) => ({
  year,
  momentCount: 3,
  isBirthYear: false,
  previewMedia: [{ id: `preview-${year}`, thumbnailUrl: 'https://x.test/a.jpg' }],
  milestones: [],
});

/** Only the reader has anything, in both years. The two relatives are still on screen (FR-003
 * chooses all three at first), saying they have nothing -- which is the ordinary shape of this
 * page and keeps the large photo the reader's (FR-010). */
function overviewFor(personId) {
  const person = personId === null ? MARIA : PEOPLE[personId];
  const mine = person.personId === 'p1';
  return {
    person,
    years: mine ? [yearRow(THIS_YEAR), yearRow(LAST_YEAR)] : [],
    lineage: personId === null ? [MARIA, KARIM, KHALED] : [PEOPLE[personId]],
  };
}

const EMPTY_HIGHLIGHTS = { highlights: [], moreCount: 0, caption: null, gateway: [] };

function momentsFor(personId, year) {
  if ((personId ?? 'p1') !== 'p1') return [];
  if (year === THIS_YEAR) return MARIA_2019;
  if (year === LAST_YEAR) return MARIA_2018;
  return [];
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
  getLifelineChain.mockReset();
  getLifelineChain.mockResolvedValue(null);
  getLifelineYear.mockReset();
  getLifelineYear.mockImplementation((personId, year, options = {}) => {
    const moments = momentsFor(personId, year);
    if (options.view === 'all') return Promise.resolve({ moments, hiddenTrips: [] });
    return Promise.resolve({
      ...EMPTY_HIGHLIGHTS,
      highlights: moments.map((moment) => ({
        kind: 'moment',
        moment,
        reason: { kind: 'starred', dismissKey: `${moment.entryId}-s` },
      })),
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Harness -- `SameYear.months.test.js`'s, unchanged.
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

const control = (tree, testID) => tree.root.findAll(
  (node) => node.props?.testID === testID && typeof node.props?.onPress === 'function',
  { deep: false },
)[0];

const node = (tree, testID) => tree.root.findAll(
  (n) => n.props?.testID === testID, { deep: false },
)[0];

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

async function mountYearPage() {
  let tree;
  await act(async () => { tree = create(<SameYear visible />); });
  mounted.push(tree);
  await flush();
  await flush();
  await press(tree, `same-year-row-${THIS_YEAR}`);
  return tree;
}

/**
 * <b>What the reader is looking at</b>: the large photo's own media id. Read off the stood-in
 * `DerivativeImage` inside `same-year-photos-current`, which is the one thing on this page that
 * cannot be true while the picture is wrong.
 */
function largePhotoId(tree) {
  const large = node(tree, 'same-year-photos-current');
  if (!large) return null;
  const images = large.findAllByType('DerivativeImage');
  return images[0]?.props?.media?.id ?? null;
}

/** The position line under the large photo -- "1 of 6". The reader's own second way of seeing
 * that a press moved something, and the one a screen reader has. */
const positionShown = (tree) => textsIn(node(tree, 'same-year-photos-position'))[0];

const monthTile = (month, year) => `calendar-month-tile-${monthKey(year, month)}`;

// ---------------------------------------------------------------------------------------------
// FR-010, the plain case first: stepping works at all, so nothing below is bought by breaking it.
// ---------------------------------------------------------------------------------------------

describe('036 FR-010: ‹ › on the large photo, with no period change in between', () => {
  it('moves one photo per press, and wraps at the ends', async () => {
    const tree = await mountYearPage();

    expect(largePhotoId(tree)).toBe('mar-1');
    expect(positionShown(tree)).toBe('1 of 6');

    await press(tree, 'same-year-photos-next');
    expect(largePhotoId(tree)).toBe('mar-2');
    expect(positionShown(tree)).toBe('2 of 6');

    await press(tree, 'same-year-photos-previous');
    expect(largePhotoId(tree)).toBe('mar-1');
    expect(positionShown(tree)).toBe('1 of 6');

    // Round the near end: ‹ from the first photo is the last of the six (June's third).
    await press(tree, 'same-year-photos-previous');
    expect(largePhotoId(tree)).toBe('jun-3');
    expect(positionShown(tree)).toBe('6 of 6');
  });
});

// ---------------------------------------------------------------------------------------------
// The defect: a year change, then one press.
// ---------------------------------------------------------------------------------------------

describe('036 fix round 1 (Important): the first › after a year change moves the photo', () => {
  it('shows the second photo of the new year, not the first one again', async () => {
    const tree = await mountYearPage();
    // The held key names a 2019 photo -- and, to make the point sharply, not even 2019's first
    // one, so there is no reading of "the first item" that could rescue the old behaviour.
    await press(tree, 'same-year-photos-next');
    expect(largePhotoId(tree)).toBe('mar-2');

    await press(tree, 'same-year-header-previous');
    expect(textsIn(node(tree, 'same-year-header-year'))[0]).toBe(String(LAST_YEAR));
    // FR-024: a different year opens on its whole year, and the large photo falls back to its
    // first photo -- which was already right before this fix.
    expect(largePhotoId(tree)).toBe('sep-1');
    expect(positionShown(tree)).toBe('1 of 3');

    // ⚠ The assertion the whole file is for. Before the fix this press moved nothing: the picture
    // stayed `sep-1` and the line stayed "1 of 3", and only a *second* press moved it.
    await press(tree, 'same-year-photos-next');
    expect(largePhotoId(tree)).toBe('sep-2');
    expect(positionShown(tree)).toBe('2 of 3');
  });

  it('and the first ‹ after a year change wraps to the last photo of the new year', async () => {
    const tree = await mountYearPage();
    await press(tree, 'same-year-photos-next');

    await press(tree, 'same-year-header-previous');
    expect(largePhotoId(tree)).toBe('sep-1');

    await press(tree, 'same-year-photos-previous');
    expect(largePhotoId(tree)).toBe('sep-3');
    expect(positionShown(tree)).toBe('3 of 3');
  });

  it('keeps moving one at a time after that, rather than skipping one to catch up', async () => {
    const tree = await mountYearPage();
    await press(tree, 'same-year-header-previous');

    await press(tree, 'same-year-photos-next');
    expect(largePhotoId(tree)).toBe('sep-2');
    await press(tree, 'same-year-photos-next');
    expect(largePhotoId(tree)).toBe('sep-3');
    await press(tree, 'same-year-photos-next');
    expect(largePhotoId(tree)).toBe('sep-1');
  });
});

// ---------------------------------------------------------------------------------------------
// The same defect by the other route: a month whose photos do not include the one held.
// ---------------------------------------------------------------------------------------------

describe('036 fix round 1 (Important): the first › after a month change moves the photo', () => {
  it('shows the second photo of the picked month, not the first one again', async () => {
    const tree = await mountYearPage();
    // March's second photo is the held one; June does not contain it.
    await press(tree, 'same-year-photos-next');
    expect(largePhotoId(tree)).toBe('mar-2');

    await press(tree, 'same-year-header-year');
    await press(tree, monthTile(JUNE, THIS_YEAR));

    expect(largePhotoId(tree)).toBe('jun-1');
    expect(positionShown(tree)).toBe('1 of 3');

    await press(tree, 'same-year-photos-next');
    expect(largePhotoId(tree)).toBe('jun-2');
    expect(positionShown(tree)).toBe('2 of 3');
  });

  it('still keeps the held photo where the picked month does hold it (FR-010)', async () => {
    const tree = await mountYearPage();
    await press(tree, 'same-year-photos-next');
    expect(largePhotoId(tree)).toBe('mar-2');

    // March *does* hold it, so the selection survives the month change untouched -- the half of
    // FR-010 that the reconciling must not trade away to fix the half above.
    await press(tree, 'same-year-header-year');
    await press(tree, monthTile(MARCH, THIS_YEAR));

    expect(largePhotoId(tree)).toBe('mar-2');
    expect(positionShown(tree)).toBe('2 of 3');

    await press(tree, 'same-year-photos-next');
    expect(largePhotoId(tree)).toBe('mar-3');
  });
});
