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
  useAuth: () => ({ user: { id: 'viewer-1', name: 'Nadia' }, isAuthenticated: true }),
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

import { getLifeline, getLifelineChain } from '../../api/LifelineApi';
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

describe('041 T007 (FR-003): tapping an age, and tapping one person\'s card', () => {
  it('opens the chosen people when the age itself is tapped', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');

    expect(has(pane, 'same-age-heading')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-heading' }))).toEqual(['Age 30']);
    // The brand/switch are hidden over an open age -- the same rule Same year's year page keeps.
    expect(has(tree.root, 'timeline-mode-switch')).toBe(false);
    // All three chosen people's own years are still on screen.
    expect(shows(pane, /^2022$/)).toBe(true);
    expect(shows(pane, /^1993$/)).toBe(true);
    expect(shows(pane, /^1966$/)).toBe(true);
    // Nobody has been narrowed to, so there is no "Show all three" to offer.
    expect(has(pane, 'same-age-show-everyone')).toBe(false);

    // The way back.
    await press(pane, 'same-age-back');
    expect(has(pane, 'same-age-ages')).toBe(true);
    expect(has(tree.root, 'timeline-mode-switch')).toBe(true);
  });

  it('opens that age showing only the tapped card\'s person', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Sami's own card at age 30 -- column 1.
    await press(pane, 'same-age-30-tap-1');

    expect(textsIn(pane.findByProps({ testID: 'same-age-heading' }))).toEqual(['Age 30']);
    expect(shows(pane, /^1993$/)).toBe(true); // Sami's own year
    expect(shows(pane, /^2022$/)).toBe(false); // Nadia's card is not drawn at all
    expect(shows(pane, /^1966$/)).toBe(false); // nor Yusuf's

    // FR-006's own "way back to everyone chosen", carried over.
    expect(has(pane, 'same-age-show-everyone')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-show-everyone' })))
      .toEqual([timelineShowAllChosenText(3)]);

    await press(pane, 'same-age-show-everyone');
    expect(shows(pane, /^2022$/)).toBe(true);
    expect(shows(pane, /^1966$/)).toBe(true);
  });

  it('tapping a card from the list goes straight to that one person, not the whole age first', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-30-tap-2'); // Yusuf's own card

    expect(textsIn(pane.findByProps({ testID: 'same-age-heading' }))).toEqual(['Age 30']);
    expect(shows(pane, /^1966$/)).toBe(true);
    expect(shows(pane, /^2022$/)).toBe(false);
    expect(shows(pane, /^1993$/)).toBe(false);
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
