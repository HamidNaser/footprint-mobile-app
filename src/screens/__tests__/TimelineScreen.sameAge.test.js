/**
 * 041 T007 (FR-002, FR-003): Same age's own face row/chooser and list of ages.
 *
 * <p>
 * Mocks follow `TimelineScreen.sameYear.test.js`'s own set, for the reason its own header gives.
 * The fixture is `spec.md`'s own worked example -- Nadia (the reader, born 1992), her father Sami
 * (born 1963) and her grandfather Yusuf (born 1936) -- so that a reviewer can check a number
 * against the spec directly rather than trusting an invented one. All three have something at age
 * 30, in their own different year (2022 / 1993 / 1966, spec's own numbers); Nadia, Sami and Yusuf
 * also each have one age nobody else does (34, 27 and 24 respectively), so the list has to show
 * more than one row and more than one card shape (content, and a gap for someone chosen who has
 * nothing at that particular age).
 * </p>
 */

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  // T008: a profile birth *date*, born late in the year -- Nadia turns 30 on 20 Nov 2022, so a
  // memory dated earlier that year (the January one the fixture below already carries) is exactly
  // `data-model.md`'s own late-birthday edge case: it must still show at age 30, with 2022 beside
  // it, because `yearForAge` is calendar-year arithmetic and never reads a birth *day*. The month
  // (`1992-11-20`) parses to the same birth *year* (1992) the fixture's own `birthYear: 1992`
  // already assumed, so every pre-existing assertion below is unaffected.
  useAuth: () => ({ user: { id: 'viewer-1', name: 'Nadia', birthDate: '1992-11-20' }, isAuthenticated: true }),
}));
jest.mock('../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(() => Promise.resolve({ moments: [], hiddenTrips: [] })),
  setTimelineMark: jest.fn(),
  clearTimelineMark: jest.fn(),
  hideTrip: jest.fn(),
  unhideTrip: jest.fn(),
  dismissCandidate: jest.fn(),
  restoreCandidate: jest.fn(),
}));
jest.mock('../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));
jest.mock('../../components/journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: () => false,
}));
jest.mock('../../components/media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});
jest.mock('../../components/media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../components/media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

import { getLifeline, getLifelineChain, getLifelineYear } from '../../api/LifelineApi';
import TimelineScreen from '../TimelineScreen';
import {
  TIMELINE_SAME_AGE_TAB_TEXT,
  TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT,
  TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT,
  TIMELINE_TRAVEL_TO_AN_AGE_TEXT,
  TIMELINE_TRAVEL_TO_A_YEAR_TEXT,
  timelineShowAllChosenText,
} from '../../components/timeline/timelineWording';

// ---------------------------------------------------------------------------------------------
// The fixture: Nadia (reader), Sami (father), Yusuf (grandfather) -- `spec.md`'s own example.
// ---------------------------------------------------------------------------------------------

const NADIA = { personId: 'p1', isSelf: true, name: 'Nadia', avatar: null, birthYear: 1992 };
const SAMI = { personId: 'p2', isSelf: false, name: 'Sami', avatar: null, birthYear: 1963, relationship: 'father' };
const YUSUF = { personId: 'p4', isSelf: false, name: 'Yusuf', avatar: null, birthYear: 1936, relationship: 'grandfather' };

const PEOPLE = { p1: NADIA, p2: SAMI, p4: YUSUF };

/** `{ column: 0 => Nadia, 1 => Sami, 2 => Yusuf }`, shared-age-30 year plus one age only this
 * person has: Nadia also at 34 (2026), Sami also at 27 (1990), Yusuf also at 24 (1960). */
const ROWS_OF = {
  p1: [
    { year: 2022, momentCount: 3, previewMedia: [{ id: 'n-2022', thumbnailUrl: 'https://x.test/n30.jpg' }], milestones: [] },
    { year: 2026, momentCount: 1, previewMedia: [{ id: 'n-2026', thumbnailUrl: 'https://x.test/n34.jpg' }], milestones: [] },
  ],
  p2: [
    { year: 1993, momentCount: 5, previewMedia: [{ id: 's-1993', thumbnailUrl: 'https://x.test/s30.jpg' }], milestones: [] },
    { year: 1990, momentCount: 1, previewMedia: [{ id: 's-1990', thumbnailUrl: 'https://x.test/s27.jpg' }], milestones: [] },
  ],
  p4: [
    { year: 1966, momentCount: 1, previewMedia: [{ id: 'y-1966', thumbnailUrl: 'https://x.test/y30.jpg' }], milestones: [] },
    { year: 1960, momentCount: 1, previewMedia: [{ id: 'y-1960', thumbnailUrl: 'https://x.test/y24.jpg' }], milestones: [] },
  ],
};

function overviewFor(personId) {
  const key = personId ?? 'p1';
  const person = PEOPLE[key];
  return {
    person,
    years: ROWS_OF[key],
    // A relative's own lineage restarts at them, as the real endpoint answers it.
    lineage: personId === null ? [NADIA, SAMI, YUSUF] : [PEOPLE[key]],
  };
}

// ---------------------------------------------------------------------------------------------
// T008: each person's own real memory at age 30, in their own year -- what the opened age page
// itself reads (`GET .../year/{year}`), as distinct from the overview rows above (which only
// the list of ages reads). Each carries a photo and a real place with coordinates, so the large
// photo, the rows, the highlights list and the Photos | Map choice all have something to draw.
// ---------------------------------------------------------------------------------------------

const photoItem = (id) => ({
  id, url: `https://x.test/${id}.jpg`, thumbnailUrl: `https://x.test/${id}-t.jpg`, kind: 'photo',
});

/** Nadia's own age-30 memory is dated in January 2022 -- months before her own birthday (20
 * Nov) -- which is the late-birthday edge case itself (spec.md's Edge Cases): a memory before a
 * person's birthday in the year they turn N must still show at N, with that real year beside it. */
const AGE_30_MEMORY_OF = {
  p1: {
    entryId: 'e-n-2022',
    title: 'New Year breakfast',
    date: '2022-01-08',
    datePrecision: 'day',
    media: [photoItem('n-2022-a')],
    authorId: 'viewer-1',
    location: { name: 'Amman', lat: 31.95, lng: 35.93 },
  },
  p2: {
    entryId: 'e-s-1993',
    title: 'New Year call',
    date: '1993-01-13',
    datePrecision: 'day',
    media: [photoItem('s-1993-a')],
    location: { name: 'Zarqa', lat: 32.07, lng: 36.09 },
  },
  p4: {
    entryId: 'e-y-1966',
    title: 'New Year with the family',
    date: '1966-01-18',
    datePrecision: 'day',
    media: [photoItem('y-1966-a')],
    location: { name: 'Salt', lat: 32.04, lng: 35.73 },
  },
};

/** The calendar year each person's own age-30 memory above is dated in -- `spec.md`'s own worked
 * example (birth year + 30), used by the mock below to answer only the right `(person, year)`. */
const AGE_30_YEAR_OF = { p1: 2022, p2: 1993, p4: 1966 };

/** Routes `getLifelineYear` to each person's own age-30 memory, at their own year, and to nothing
 * for any other year -- so a column read at the wrong year (a bug this task's whole point is to
 * avoid) would show up as a missing memory rather than silently finding somebody else's. */
function withAge30Memories() {
  getLifelineYear.mockImplementation((personId, year, options = {}) => {
    const key = personId ?? 'p1';
    const memory = AGE_30_MEMORY_OF[key];
    if (!memory || year !== AGE_30_YEAR_OF[key]) {
      return Promise.resolve(
        options.view === 'all'
          ? { moments: [], hiddenTrips: [] }
          : { highlights: [], moreCount: 0, caption: null, gateway: [] },
      );
    }
    if (options.view === 'all') {
      return Promise.resolve({ moments: [memory], hiddenTrips: [] });
    }
    return Promise.resolve({
      highlights: [{ kind: 'moment', moment: memory, reason: null }],
      moreCount: 0,
      caption: null,
      gateway: [],
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Helpers -- the same shapes `TimelineScreen.sameYear.test.js` already uses.
// ---------------------------------------------------------------------------------------------

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
});

function fakeNavigation() {
  return { navigate: jest.fn(), addListener: jest.fn(() => () => {}) };
}

const mounted = [];
function keep(tree) {
  mounted.push(tree);
  return tree;
}

async function mount() {
  let tree;
  await act(async () => {
    tree = create(<TimelineScreen navigation={fakeNavigation()} />);
  });
  await flush();
  await flush();
  return keep(tree);
}

afterEach(() => {
  act(() => {
    mounted.forEach((tree) => tree.unmount());
  });
  mounted.length = 0;
});

const nodeFor = (root, testID) => root.findAllByProps({ testID })[0] || null;
const has = (root, testID) => root.findAllByProps({ testID }).length > 0;

const generations = (tree) => nodeFor(tree.root, 'timeline-generations-pane');
const sameAge = (tree) => nodeFor(tree.root, 'timeline-same-age-pane');

async function press(root, testID) {
  await act(async () => {
    root.findByProps({ testID }).props.onPress();
  });
  await flush();
  await flush();
}

function textsIn(node) {
  return node.findAllByType(Text).map((found) => {
    const children = Array.isArray(found.props.children)
      ? found.props.children.flat(3)
      : [found.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const shows = (node, pattern) => textsIn(node).some((text) => pattern.test(text));

function hidden(node) {
  const style = node.props.style;
  const flat = (Array.isArray(style) ? style : [style]).filter(Boolean);
  return flat.some((one) => one && one.display === 'none');
}

/** Same age's own list of ages, as row numbers, newest/highest first. */
function sameAgeRows(root) {
  return root
    .findAll((n) => typeof n.type === 'string' && /^same-age-row-\d+$/.test(n.props?.testID || ''))
    .map((n) => Number(n.props.testID.replace('same-age-row-', '')));
}

function chosenColumns(root) {
  const columns = [];
  for (let column = 0; column < 3; column += 1) {
    if (has(root, `people-rail-tick-${column}`)) columns.push(column);
  }
  return columns;
}

async function goToSameAge(tree) {
  await press(tree.root, 'timeline-mode-same-age');
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
  getLifelineChain.mockReset();
  getLifelineChain.mockResolvedValue(null); // not deployed: both sides degrade to the lineage
});

// ---------------------------------------------------------------------------------------------
// FR-001: Same age is reachable from the switch, and switching to it shows its own content.
// ---------------------------------------------------------------------------------------------

describe('041 T007 (FR-001/FR-002/FR-003): switching to Same age', () => {
  it('shows the list of ages, not Generations or Same year', async () => {
    const tree = await mount();
    await goToSameAge(tree);

    expect(hidden(generations(tree))).toBe(true);
    const pane = sameAge(tree);
    expect(pane).not.toBeNull();
    expect(hidden(pane)).toBe(false);

    await flush();
    expect(has(pane, 'same-age-ages')).toBe(true);
    expect(shows(pane, new RegExp(`^${TIMELINE_TRAVEL_TO_AN_AGE_TEXT}$`))).toBe(true);
    // Not Same year's own heading, and not Same year's list at all.
    expect(shows(pane, new RegExp(`^${TIMELINE_TRAVEL_TO_A_YEAR_TEXT}$`))).toBe(false);
    expect(has(tree.root, 'timeline-same-year-pane')).toBe(false); // never mounted
  });

  it('reads Same age\'s own overviews only once it is chosen, same as Same year', async () => {
    const tree = await mount();
    getLifeline.mockClear();
    expect(has(tree.root, 'timeline-same-age-pane')).toBe(false);

    await goToSameAge(tree);
    await flush();

    // One read per column that holds a person -- the reader, the father, the grandfather.
    expect(getLifeline.mock.calls.map(([id]) => id ?? 'me').sort()).toEqual(['me', 'p2', 'p4'].sort());
  });
});

// ---------------------------------------------------------------------------------------------
// FR-002: the face row, exactly as Same year's.
// ---------------------------------------------------------------------------------------------

describe('041 T007 (FR-002): the face row and father/mother switch', () => {
  it('offers the same father/mother switch Same year does', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(has(pane, 'people-rail')).toBe(true);
    expect(has(pane, 'people-rail-father-0')).toBe(true);
    expect(has(pane, 'people-rail-mother-0')).toBe(true);
  });

  it('tells a screen reader that a tap chooses, not that it opens years', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();

    expect(sameAge(tree).findByProps({ testID: 'people-rail-face-p2' }).props.accessibilityHint)
      .toBe(TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT);
  });

  it('lets any one, two or all three be chosen, and the list of ages follows', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // All three chosen at first (FR-003): ages 34 (Nadia only), 30 (everyone), 27 (Sami only),
    // 24 (Yusuf only).
    expect(sameAgeRows(pane)).toEqual([34, 30, 27, 24]);

    // Leave Yusuf out: his own exclusive age (24) drops off the list entirely (FR-004's analogue
    // for Same age -- an age nobody shown has anything in is not listed).
    await press(pane, 'people-rail-face-p4');
    expect(chosenColumns(pane)).toEqual([0, 1]);
    expect(sameAgeRows(pane)).toEqual([34, 30, 27]);

    // And tapping again brings him back.
    await press(pane, 'people-rail-face-p4');
    expect(sameAgeRows(pane)).toEqual([34, 30, 27, 24]);
  });

  it('keeps the last chosen person chosen, with the same note Same year uses', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(has(pane, 'people-rail-note')).toBe(false);

    await press(pane, 'people-rail-face-p4');
    await press(pane, 'people-rail-face-p2');

    expect(chosenColumns(pane)).toEqual([0]);
    expect(textsIn(pane.findByProps({ testID: 'people-rail-note' })))
      .toEqual([TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT]);

    // The refused tap: the last chosen person stays chosen.
    await press(pane, 'people-rail-face-p1');
    expect(chosenColumns(pane)).toEqual([0]);
    expect(sameAgeRows(pane)).toEqual([34, 30]); // Nadia's own two ages only
  });
});

// ---------------------------------------------------------------------------------------------
// FR-003: one row per age, a card per chosen person with a picture, a count and their own year.
// ---------------------------------------------------------------------------------------------

describe('041 T007 (FR-003): the list of ages\' own cards', () => {
  it('shows each chosen person\'s own real year on their card at a shared age', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    const row30 = pane.findByProps({ testID: 'same-age-row-30' });
    // Spec's own worked example: age 30 is 2022 for Nadia, 1993 for Sami, 1966 for Yusuf.
    expect(shows(row30, /^2022$/)).toBe(true);
    expect(shows(row30, /^1993$/)).toBe(true);
    expect(shows(row30, /^1966$/)).toBe(true);

    expect(has(row30, 'same-age-30-count-0')).toBe(true);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-0' }))).toEqual(['3']);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-1' }))).toEqual(['5']);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-2' }))).toEqual(['1']);
  });

  it('draws a card, not an empty slot, for a chosen person with nothing at that particular age', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Age 34 is Nadia's own exclusive age; Sami and Yusuf are still chosen, so their slots are
    // drawn (a gap card, with their own year on it), never left empty the way an unchosen
    // person's slot would be.
    const row34 = pane.findByProps({ testID: 'same-age-row-34' });
    expect(has(row34, 'same-age-34-slot-0')).toBe(true);
    expect(has(row34, 'same-age-34-slot-1')).toBe(true);
    expect(has(row34, 'same-age-34-slot-2')).toBe(true);
    expect(has(row34, 'same-age-34-picture-0')).toBe(true); // Nadia's own content
    expect(has(row34, 'same-age-34-picture-1')).toBe(false); // Sami: a gap, no picture
    // Sami's own year for 34 (1963 + 34) is still on the card.
    expect(shows(row34, /^1997$/)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-003: tapping the age, and tapping one card.
// ---------------------------------------------------------------------------------------------

describe('041 T007/T008 (FR-003): tapping an age, and tapping one person\'s card', () => {
  // T008 replaced the minimal placeholder age-open view with the real page, built from 036's own
  // `SameYearHeader`/`SameYearPhotos`/`SameYearList` -- so the back control and the heading are
  // now those components' own testIDs (`same-year-header-back`/`same-year-header-year`), not the
  // placeholder's `same-age-back`/`same-age-heading`. `same-age-show-everyone` is this file's own
  // wrapper, carried over unchanged.
  it('opens the chosen people when the age itself is tapped', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    expect(has(pane, 'same-year-header-year')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toEqual(['Age 30']);
    // The brand/switch are hidden over an open age -- the same rule Same year's year page keeps.
    expect(has(tree.root, 'timeline-mode-switch')).toBe(false);
    // All three chosen people's own years are still on screen (the line of years, FR-005).
    const yearsLine = pane.findByProps({ testID: 'same-year-header-years-line' });
    expect(shows(yearsLine, /You 2022/)).toBe(true);
    expect(shows(yearsLine, /Sami 1993/)).toBe(true);
    expect(shows(yearsLine, /Yusuf 1966/)).toBe(true);
    // Nobody has been narrowed to, so there is no "Show all three" to offer.
    expect(has(pane, 'same-age-show-everyone')).toBe(false);

    // The way back.
    await press(pane, 'same-year-header-back');
    expect(has(pane, 'same-age-ages')).toBe(true);
    expect(has(tree.root, 'timeline-mode-switch')).toBe(true);
  });

  it('opens that age showing only the tapped card\'s person, with the others\' rows dimmed, not gone (FR-017)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Sami's own card at age 30 -- column 1.
    await press(pane, 'same-age-30-tap-1');
    await flush();

    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toEqual(['Age 30']);
    // The header's own line of years narrows to the one person shown, exactly as the large photo
    // and the highlights list do.
    let yearsLine = pane.findByProps({ testID: 'same-year-header-years-line' });
    expect(shows(yearsLine, /Sami 1993/)).toBe(true);
    expect(shows(yearsLine, /You 2022/)).toBe(false);
    expect(shows(yearsLine, /Yusuf 1966/)).toBe(false);
    // But the photo *rows* are Same year's own FR-017: every chosen person's row is still drawn,
    // dimmed rather than removed -- so Nadia's and Yusuf's own rows (and years) are still there.
    expect(has(pane, 'same-year-photos-row-0')).toBe(true);
    expect(has(pane, 'same-year-photos-row-1')).toBe(true);
    expect(has(pane, 'same-year-photos-row-2')).toBe(true);
    expect(shows(pane, /2022/)).toBe(true);
    expect(shows(pane, /1966/)).toBe(true);

    // FR-006's own "way back to everyone chosen", carried over.
    expect(has(pane, 'same-age-show-everyone')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-show-everyone' })))
      .toEqual([timelineShowAllChosenText(3)]);

    await press(pane, 'same-age-show-everyone');
    yearsLine = pane.findByProps({ testID: 'same-year-header-years-line' });
    expect(shows(yearsLine, /You 2022/)).toBe(true);
    expect(shows(yearsLine, /Yusuf 1966/)).toBe(true);
  });

  it('tapping a card from the list goes straight to that one person, not the whole age first', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-30-tap-2'); // Yusuf's own card
    await flush();

    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toEqual(['Age 30']);
    const yearsLine = pane.findByProps({ testID: 'same-year-header-years-line' });
    expect(shows(yearsLine, /Yusuf 1966/)).toBe(true);
    expect(shows(yearsLine, /You 2022/)).toBe(false);
    expect(shows(yearsLine, /Sami 1993/)).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// T008 (FR-004-FR-007, SC-001, SC-005): the opened age's own real page, built from 036's parts.
// ---------------------------------------------------------------------------------------------

describe('041 T008: the age page itself', () => {
  beforeEach(() => {
    withAge30Memories();
  });

  it('labels the large photo with its owner, age and year (FR-005)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-owner' })))
      .toContain('You · Nadia · 30 · 2022');
  });

  it('reads each row as "age · year", with the real count beside it (FR-005)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    expect(shows(pane.findByProps({ testID: 'same-year-photos-row-0' }), /^30 · 2022 · 1 memory$/)).toBe(true);
    expect(shows(pane.findByProps({ testID: 'same-year-photos-row-1' }), /^30 · 1993 · 1 memory$/)).toBe(true);
    expect(shows(pane.findByProps({ testID: 'same-year-photos-row-2' }), /^30 · 1966 · 1 memory$/)).toBe(true);
  });

  it('offers Photos | Map, each map place carrying its own owner\'s year (FR-005, FR-007)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    expect(has(pane, 'same-year-photos-tabs')).toBe(true);
    await press(pane, 'same-year-photos-tab-map');

    expect(has(pane, 'same-year-map')).toBe(true);
    // Each of the three places carries its own owner's own year beside it -- not one shared year.
    expect(shows(pane.findByProps({ testID: 'same-year-map' }), /^2022$/)).toBe(true);
    expect(shows(pane.findByProps({ testID: 'same-year-map' }), /^1993$/)).toBe(true);
    expect(shows(pane.findByProps({ testID: 'same-year-map' }), /^1966$/)).toBe(true);
  });

  it('lists each person\'s own January memory, each with its own real date (FR-006, FR-007)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    const list = pane.findByProps({ testID: 'same-year-list' });
    expect(shows(list, /New Year breakfast/)).toBe(true);
    expect(shows(list, /8 Jan 2022/)).toBe(true);
    expect(shows(list, /New Year call/)).toBe(true);
    expect(shows(list, /13 Jan 1993/)).toBe(true);
    expect(shows(list, /New Year with the family/)).toBe(true);
    expect(shows(list, /18 Jan 1966/)).toBe(true);
  });

  // spec.md's Edge Cases: "A person born late in the year: a memory before their birthday in the
  // year they turn N shows at N; the real year beside the age makes this plain." Nadia's own
  // profile birth date is 20 Nov 1992 (mocked `useAuth` above); her age-30 memory is dated 8 Jan
  // 2022, nine months *before* that birthday in the year she turns 30. `yearForAge` is calendar-
  // year arithmetic and never reads a birth day, so this already shows correctly by construction
  // -- this test is what pins that it actually does.
  it('shows a memory dated before a birthday in the year someone turns N, at N, with that real year (FR-006 edge case)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    const list = pane.findByProps({ testID: 'same-year-list' });
    expect(shows(list, /New Year breakfast/)).toBe(true);
    expect(shows(list, /8 Jan 2022/)).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-owner' })))
      .toContain('You · Nadia · 30 · 2022');
  });

  // SC-005: "In a check with three people born in different years, every memory shown at an age
  // belongs to that person's year for it, and none is missing."
  it('shows all three people\'s own memories at age 30, each in their own year, none missing (SC-005)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    const list = pane.findByProps({ testID: 'same-year-list' });
    // Each memory's own date carries its own person's own year -- 2022, 1993 and 1966 -- never
    // the wrong one and never missing.
    expect(shows(list, /8 Jan 2022/)).toBe(true);
    expect(shows(list, /13 Jan 1993/)).toBe(true);
    expect(shows(list, /18 Jan 1966/)).toBe(true);
    // Confirmed with the reads themselves: each person was read at their own year, and never at
    // the wrong one.
    const calls = getLifelineYear.mock.calls.map(([id, year]) => `${id ?? 'me'}:${year}`);
    calls.forEach((call) => expect(call).toMatch(/^(me:2022|p2:1993|p4:1966)$/));
    expect(calls).toContain('me:2022');
    expect(calls).toContain('p2:1993');
    expect(calls).toContain('p4:1966');
  });

  it('words a count line with that person\'s own year (FR-007)', async () => {
    const tree = await mount();

    // Sami has a second, un-highlighted memory in March of his own age-30 year (1993) -- which
    // `listGroups` draws as a count line, not a row of its own.
    const samiExtra = {
      entryId: 'e-s-1993-extra',
      title: 'Birthday lunch',
      date: '1993-03-02',
      datePrecision: 'day',
      media: [],
      location: { name: 'Zarqa' },
    };
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      if (options.view === 'all') {
        return Promise.resolve({
          moments: key === 'p2' ? [memory, samiExtra] : [memory],
          hiddenTrips: [],
        });
      }
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: memory, reason: null }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });

    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    const list = pane.findByProps({ testID: 'same-year-list' });
    // Never a bare "Sami: 1 memory →" with no period at all -- his own year (1993) is on it.
    expect(shows(list, /Sami: 1 memory · March 1993 →/)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-008: Generations and Same year keep their own switch label and tab.
// ---------------------------------------------------------------------------------------------

describe('041 T007 (FR-008): Generations and Same year are untouched', () => {
  it('still offers the Same age tab, last, from Generations', async () => {
    const tree = await mount();
    expect(has(tree.root, 'timeline-mode-same-age')).toBe(true);
    expect(textsIn(tree.root.findByProps({ testID: 'timeline-mode-same-age' })))
      .toEqual([TIMELINE_SAME_AGE_TAB_TEXT]);
  });

  it('opens on Generations, with its own years, and never reads Same age\'s extra columns', async () => {
    const tree = await mount();
    expect(getLifeline.mock.calls.map(([id]) => id ?? 'me')).toEqual(['me']);
  });
});
