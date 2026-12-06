/**
 * 033 T011 -- `TimelineScreen.js` as the container of `data-model.md`, wiring T005-T010
 * together for User Story 1 ("open the tab, tap a year, compare the caption and highlights with
 * the web"):
 *
 *   - FR-001: opens on the viewer's own years list.
 *   - FR-016 (the part owned here): Show all keeps the photo area pinned above, exactly as the
 *     highlights year page does, with the caption hidden.
 *   - FR-023: loading is shown as loading, for both the years list and a year page -- never a
 *     stand-in row.
 *   - a year-load failure shows "Couldn't load this year" with "Try again".
 *   - FR-028: none of the removed items (suggestion cards, the audio bar, the world-events
 *     line, the at-my-age block, the separate milestone list, the five-year strip, the plain
 *     photo grid, the "Your Nth year" header) appear anywhere on this screen.
 *
 * `LifelineApi` is mocked so this file controls what Timeline shows; `DerivativeImage` and
 * `VideoThumbnail` are stood in for the same way `YearList.test.js`/`YearMedia.test.js`/
 * `HighlightList.test.js` already do it in this repo.
 *
 * 033 T014: `MomentRow.js` now always mounts `MemoryPanel` under its own row once expanded,
 * which reaches `JournalApi` (-> `ApiClient.js` -> `@react-native-async-storage`, which cannot
 * load under jest) and `JournalEntryCard.js`'s `isOwnMemory` the moment this screen is imported
 * at all -- regardless of whether any row in this file's own fixtures is ever expanded. Mocked
 * the same way `MemoryPanel.test.js` (T013) already does it, so this file's own tests, which
 * never touch expand/collapse, are otherwise unaffected. `useAuth` is mocked for the same reason
 * `JournalScreen.calendar.test.js` already mocks it: `TimelineScreen.js` now reads
 * `authUser?.id` for `MemoryPanel`'s FR-021 "Open in Journal".
 */

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'viewer-1', name: 'Viewer' }, isAuthenticated: true }),
}));
jest.mock('../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(),
}));
jest.mock('../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));
jest.mock('../../components/journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) =>
    !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId),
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
import { Text, TouchableOpacity } from 'react-native';
import { getLifeline, getLifelineChain, getLifelineYear } from '../../api/LifelineApi';
import TimelineScreen from '../TimelineScreen';
import {
  TIMELINE_YEAR_LOAD_ERROR_TEXT,
  TIMELINE_RETRY_BUTTON_TEXT,
  TIMELINE_BACK_TO_HIGHLIGHTS_TEXT,
  TIMELINE_FACE_OPENS_YEARS_HINT_TEXT,
} from '../../components/timeline/timelineWording';

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const shows = (tree, pattern) => texts(tree).some((t) => pattern.test(t));

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

/** A promise plus its resolve/reject, for controlling exactly when a mocked call settles. */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const OVERVIEW = {
  person: { personId: 'p1', isSelf: true, name: 'Maria', birthYear: 1985 },
  years: [
    { year: 2019, momentCount: 7, isBirthYear: false, previewMedia: [] },
    { year: 2018, momentCount: 3, isBirthYear: false, previewMedia: [] },
  ],
  lineage: [{ personId: 'p1', isSelf: true, name: 'Maria', avatar: null }],
};

const HIGHLIGHTS_YEAR = {
  highlights: [
    { kind: 'moment', event: null, tripMembers: null, moment: { entryId: 'm1', date: '2019-01-03', text: 'Grandma told me how she met Grandpa', media: [] }, reason: { kind: 'story' } },
  ],
  moreCount: 330,
  caption: { text: 'Married · Moved to Amman', source: 'auto' },
  gateway: [],
};

const ALL_YEAR = {
  moments: [
    { entryId: 'm1', date: '2019-01-03', text: 'Grandma told me how she met Grandpa', media: [] },
    { entryId: 'm2', date: '2019-06-04', text: "Eid at Aunt Huda's", media: [] },
  ],
  hiddenTrips: [],
};

function mockYearCalls({ highlights = HIGHLIGHTS_YEAR, all = ALL_YEAR } = {}) {
  getLifelineYear.mockImplementation((personId, year, options = {}) => {
    if (options.view === 'all') return Promise.resolve(all);
    return Promise.resolve(highlights);
  });
}

async function mount(props) {
  let tree;
  await act(async () => {
    tree = create(<TimelineScreen navigation={{ navigate: jest.fn() }} {...props} />);
  });
  await flush();
  return tree;
}

function tapYearRow(tree, year) {
  act(() => {
    tree.root.findByProps({ testID: `year-row-${year}` }).props.onPress();
  });
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifelineChain.mockReset();
  getLifelineChain.mockResolvedValue(null); // default: chain-fallback, switching off (see useTimelineData.js)
  getLifelineYear.mockReset();
});

describe('FR-001: opens on the viewer\'s own years', () => {
  it('shows the years list on mount, not a year page', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();

    const tree = await mount();

    expect(tree.root.findAllByProps({ testID: 'year-list' }).length).toBeGreaterThan(0);
    expect(shows(tree, /^2019$/)).toBe(true);
    expect(shows(tree, /^2018$/)).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'year-media' })).toHaveLength(0);
    // FR-001 never reaches the server with anything but the viewer's own id (no personId).
    expect(getLifeline).toHaveBeenCalledWith(null);
  });

  it('tapping a year opens that year\'s page', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();

    const tree = await mount();
    tapYearRow(tree, 2019);
    await flush();

    expect(shows(tree, /^2019$/)).toBe(true); // YearHeader's own year text
    expect(tree.root.findAllByProps({ testID: 'year-media' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'highlight-list' }).length).toBeGreaterThan(0);
    expect(getLifelineYear).toHaveBeenCalledWith(null, 2019, expect.objectContaining({ view: 'highlights' }));
  });
});

describe('FR-023: loading is shown as loading, not stand-in rows', () => {
  it('the years list shows its own loading state while the overview is in flight', async () => {
    const d = deferred();
    getLifeline.mockReturnValue(d.promise);

    let tree;
    await act(async () => {
      tree = create(<TimelineScreen navigation={{ navigate: jest.fn() }} />);
    });

    expect(tree.root.findAllByProps({ testID: 'year-list-loading' }).length).toBeGreaterThan(0);

    await act(async () => { d.resolve(OVERVIEW); await d.promise; });
  });

  it('the year page shows a loading state while the year is in flight', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    const d = deferred();
    getLifelineYear.mockReturnValue(d.promise);

    const tree = await mount();
    tapYearRow(tree, 2019);
    await flush();

    expect(tree.root.findAllByProps({ testID: 'year-loading' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'year-media' })).toHaveLength(0);

    await act(async () => { d.resolve(HIGHLIGHTS_YEAR); await d.promise; });
  });
});

describe('a year-load failure shows "Couldn\'t load this year" with "Try again"', () => {
  it('shows the error and retries the fetch on "Try again"', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    getLifelineYear.mockRejectedValueOnce(new Error('network down'));

    const tree = await mount();
    tapYearRow(tree, 2019);
    await flush();

    expect(shows(tree, new RegExp(TIMELINE_YEAR_LOAD_ERROR_TEXT))).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'year-media' })).toHaveLength(0);

    getLifelineYear.mockResolvedValueOnce(HIGHLIGHTS_YEAR);
    const retry = tree.root.findAllByType(TouchableOpacity).find(
      (node) => node.props.accessibilityLabel === TIMELINE_RETRY_BUTTON_TEXT,
    );
    expect(retry).toBeTruthy();

    await act(async () => { retry.props.onPress(); });
    await flush();

    expect(shows(tree, new RegExp(TIMELINE_YEAR_LOAD_ERROR_TEXT))).toBe(false);
    expect(tree.root.findAllByProps({ testID: 'year-media' }).length).toBeGreaterThan(0);
  });
});

describe('Show all keeps the photo area pinned with the caption hidden (FR-016)', () => {
  async function openShowAll(tree) {
    tapYearRow(tree, 2019);
    await flush();
    const showAllBtn = tree.root.findByProps({ testID: 'highlight-list-show-all' });
    await act(async () => { showAllBtn.props.onPress(); });
    await flush();
  }

  it('shows the photo area above Show all\'s list, and hides the caption', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();

    const tree = await mount();
    expect(shows(tree, /Married · Moved to Amman/)).toBe(false); // not visible before opening the year

    await openShowAll(tree);

    expect(tree.root.findAllByProps({ testID: 'year-media' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'show-all-list' }).length).toBeGreaterThan(0);
    // The caption is hidden in Show all (FR-016), though the same year's caption text is real.
    expect(shows(tree, /Married · Moved to Amman/)).toBe(false);
    expect(shows(tree, /Eid at Aunt Huda's/)).toBe(true);
  });

  it('"Back to highlights" returns to the highlights view, with the caption showing again', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();

    const tree = await mount();
    await openShowAll(tree);

    const back = tree.root.findByProps({ accessibilityLabel: TIMELINE_BACK_TO_HIGHLIGHTS_TEXT });
    await act(async () => { back.props.onPress(); });
    await flush();

    expect(tree.root.findAllByProps({ testID: 'show-all-list' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'highlight-list' }).length).toBeGreaterThan(0);
    expect(shows(tree, /Married · Moved to Amman/)).toBe(true);
  });
});

/**
 * FR-028 (spec.md, "Removed", binding text): "The phone Timeline MUST NOT show the suggestion
 * cards, the audio bar, the 'story' taken from the first memory, the world-events line, the
 * at-age block, the separate milestone list, the five-year strip, the plain photo grid or the
 * 'Your Nth year' header."
 *
 * Nine items; each is checked below by name. Markers (exact strings, icon names) come from the
 * pre-T011 `TimelineScreen.js` itself (`git show <rev before T011>:src/screens/TimelineScreen.js`)
 * -- the file this task's own header calls "a wholesale rewrite, not a patch" -- so each check
 * is tied to what that removed code actually rendered, not a guess at its shape:
 *   1. suggestion cards   -- `TimelineCandidateCard.js`'s own `accessibilityLabel="Suggested
 *      memory"` card, with "Tell the story"/"Not really" buttons.
 *   2. the audio bar      -- `AudioBar`'s own "No voice recording for this year yet" (no
 *      `audioUrl`) or its "0:42" placeholder time (an `audioUrl` present).
 *   3. the "story"        -- `storyText`'s own fallbacks, "No written reflection for this year
 *      yet." and "The year <name> begins."
 *   4. world-events line  -- the `worldChip`'s own `Ionicons name="earth"` + `world.headline`.
 *   5. at-age block       -- `atAgeInline`'s own "⏳ At age <n>" title.
 *   6. milestone list     -- `years[].milestones`, drawn with `MILESTONE_ICONS` glyphs and each
 *      milestone's own title, a field `YearList.test.js`'s own fixture comment confirms the
 *      backend still sends per year row even though `YearList.js` itself never reads it.
 *   7. five-year strip    -- `TimelineAxis`'s own window of up to `WINDOW = 5` year nodes,
 *      each a bare year number -- distinguished from `YearHeader`'s one, current-year number by
 *      checking no *other* listed year's number appears on the year page.
 *   8. plain photo grid   -- the old `mediaZone`'s own "Photos & Videos" header.
 *   9. "Your Nth year"    -- the old header's own `headerTitle`.
 *
 * Two mounts: the first with the same fixtures the rest of this file already uses (nothing in
 * them could render any of the above); the second deliberately adds the exact fields the old
 * screen read for items 2-6 (`years[].milestones`, `world`, `atAge`, `audioUrl`) to the
 * response, so the proof is that the new screen ignores data shaped for the removed UI, not
 * merely that nothing here ever supplies it.
 */
describe('FR-028: none of the removed items ever render on this screen', () => {
  const suggestionCardMarkers = (tree) => {
    const all = texts(tree);
    return all.some((t) => /Suggested memory|Tell the story|Not really/i.test(t))
      || tree.root.findAllByProps({ accessibilityLabel: 'Suggested memory' }).length > 0;
  };

  it('carries none of the nine removed items, with this file\'s own ordinary fixtures', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();

    const tree = await mount();
    tapYearRow(tree, 2019);
    await flush();

    const all = texts(tree);

    // 1. suggestion cards
    expect(suggestionCardMarkers(tree)).toBe(false);
    // 2. the audio bar (both the no-recording and the has-recording form)
    expect(all.some((t) => /No voice recording|no recording/i.test(t))).toBe(false);
    expect(all.some((t) => /^0:42$/.test(t))).toBe(false);
    // 3. the "story" taken from the first memory
    expect(all.some((t) => /No written reflection for this year yet/i.test(t))).toBe(false);
    expect(all.some((t) => /^The year .+ begins\.?$/i.test(t))).toBe(false);
    // 4. the world-events line
    expect(all.some((t) => /earth|world event/i.test(t))).toBe(false);
    // 5. the at-age block
    expect(all.some((t) => /At age \d/.test(t) || /At my age|⏳/.test(t))).toBe(false);
    // 6. the separate milestone list (glyphs from the old MILESTONE_ICONS)
    expect(all.some((t) => /🎉|🕊️|📚|🎓|💼|📦|👶|💍|🏠|✈️/.test(t))).toBe(false);
    // 7. the five-year strip -- no year other than the one actually open (2019) appears as a
    // bare number; 2018 (the sibling year in OVERVIEW) is the one to watch for.
    expect(all.some((t) => /^2018$/.test(t))).toBe(false);
    // 8. the plain photo grid
    expect(all.some((t) => t.includes('Photos & Videos'))).toBe(false);
    // 9. "Your Nth year" header
    expect(all.some((t) => /^Your \d+(st|nd|rd|th) year/.test(t))).toBe(false);
  });

  it('carries none of the nine removed items even when the response still carries the old fields', async () => {
    // The exact fields the pre-T011 screen read for items 2, 3's fallback is data-independent,
    // 4, 5 and 6 -- proving the new screen does not merely lack a trigger for them, but ignores
    // them outright when the backend still sends them.
    const overviewWithLegacyFields = {
      ...OVERVIEW,
      years: [
        {
          ...OVERVIEW.years[0],
          milestones: [
            { type: 'married', date: '2019-06-01', title: 'Married Sam', precision: 'day' },
          ],
        },
        OVERVIEW.years[1],
      ],
    };
    const highlightsWithLegacyFields = {
      ...HIGHLIGHTS_YEAR,
      age: 34,
      world: { headline: 'Something happened in the world', summary: 'A summary of it.' },
      atAge: [{ personId: 'p2', isSelf: false, name: 'Dad', year: 1975, momentCount: 2 }],
      audioUrl: 'https://example.test/recording.m4a',
    };

    getLifeline.mockResolvedValue(overviewWithLegacyFields);
    mockYearCalls({ highlights: highlightsWithLegacyFields });

    const tree = await mount();
    tapYearRow(tree, 2019);
    await flush();

    const all = texts(tree);

    expect(suggestionCardMarkers(tree)).toBe(false);
    expect(all.some((t) => /No voice recording|no recording/i.test(t))).toBe(false);
    expect(all.some((t) => /^0:42$/.test(t))).toBe(false);
    expect(all.some((t) => /No written reflection for this year yet/i.test(t))).toBe(false);
    expect(all.some((t) => /^The year .+ begins\.?$/i.test(t))).toBe(false);
    expect(all.some((t) => /Something happened in the world/.test(t))).toBe(false);
    expect(all.some((t) => /earth|world event/i.test(t))).toBe(false);
    expect(all.some((t) => /At age \d/.test(t) || /At my age|⏳/.test(t))).toBe(false);
    expect(all.some((t) => t.includes('Married Sam'))).toBe(false);
    expect(all.some((t) => /🎉|🕊️|📚|🎓|💼|📦|👶|💍|🏠|✈️/.test(t))).toBe(false);
    expect(all.some((t) => /^2018$/.test(t))).toBe(false);
    expect(all.some((t) => t.includes('Photos & Videos'))).toBe(false);
    expect(all.some((t) => /^Your \d+(st|nd|rd|th) year/.test(t))).toBe(false);
  });
});

// -------------------------------------------------------------------------------------------
// 033 T023 -- PeopleRail, above YearList, actually driving person/path (FR-002).
// -------------------------------------------------------------------------------------------

/** Depth-first `testID`s in render order, so "above" can be checked by position rather than by
 * guessing at styling. */
function orderedTestIds(node, acc = []) {
  if (node == null) return acc;
  if (Array.isArray(node)) {
    node.forEach((n) => orderedTestIds(n, acc));
    return acc;
  }
  if (node.props && node.props.testID) acc.push(node.props.testID);
  if (node.children) orderedTestIds(node.children, acc);
  return acc;
}

const OVERVIEW_WITH_FATHER = {
  person: { personId: 'p1', isSelf: true, name: 'Maria', birthYear: 1985 },
  years: [{ year: 2019, momentCount: 7, isBirthYear: false, previewMedia: [] }],
  lineage: [
    { personId: 'p1', isSelf: true, name: 'Maria', avatar: null },
    { personId: 'p2', isSelf: false, name: 'Karim', avatar: null },
  ],
};

const OVERVIEW_FOR_FATHER = {
  person: { personId: 'p2', isSelf: false, name: 'Karim', birthYear: 1960 },
  years: [{ year: 1995, momentCount: 3, isBirthYear: false, previewMedia: [] }],
  lineage: [
    { personId: 'p1', isSelf: true, name: 'Maria', avatar: null },
    { personId: 'p2', isSelf: false, name: 'Karim', avatar: null },
  ],
};

/** A real (non-fallback) chain, two generations deep, so the switch between them has somewhere
 * to point -- `getLifelineChain` echoes back whichever `path` it was asked for, the same way the
 * real endpoint reports "the path as the backend actually walked it". */
function mockRealChain() {
  getLifelineChain.mockImplementation((personId, path = []) => Promise.resolve({
    steps: [
      { person: { personId: 'p1', isSelf: true, name: 'Maria', avatar: null }, father: { name: 'Khaled' }, mother: { name: 'Lina' } },
      { person: { personId: path[0] === 'mother' ? 'mother-id' : 'father-id', name: path[0] === 'mother' ? 'Lina' : 'Khaled', avatar: null }, father: null, mother: null },
    ],
    path,
  }));
}

describe('033 T023: PeopleRail, above YearList, driving person/path (FR-002)', () => {
  it('renders the people rail above the years list, naming the viewer below the row', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();

    const tree = await mount();

    const ids = orderedTestIds(tree.toJSON());
    expect(ids).toContain('people-rail');
    expect(ids).toContain('year-list');
    expect(ids.indexOf('people-rail')).toBeLessThan(ids.indexOf('year-list'));
    expect(shows(tree, /^You$/)).toBe(true);
  });

  // 036 T010 renamed this: it used to say "switches personId", which was 033's own mechanism and
  // is gone -- a tap now moves the chosen *depth* in the reader's own line (research R14). What it
  // asserts was always about what a reader sees, and is unchanged.
  it('tapping a relative\'s face shows their years: a new overview is fetched and the years list changes', async () => {
    getLifeline.mockImplementation((personId) => Promise.resolve(personId === 'p2' ? OVERVIEW_FOR_FATHER : OVERVIEW_WITH_FATHER));
    mockYearCalls();

    const tree = await mount();
    expect(shows(tree, /^2019$/)).toBe(true);
    expect(getLifeline).toHaveBeenCalledWith(null);

    const fatherFace = tree.root.findByProps({ testID: 'people-rail-face-p2' });
    await act(async () => { fatherFace.props.onPress(); });
    await flush();

    expect(getLifeline).toHaveBeenCalledWith('p2');
    expect(shows(tree, /^1995$/)).toBe(true);
    expect(shows(tree, /^2019$/)).toBe(false);
    expect(shows(tree, /^Karim$/)).toBe(true); // the rail's own caption, not "You"
  });

  it('tells a screen reader what tapping a face on this screen does', async () => {
    // Fix (036 T008, review round 1, Important 2): the face's label is the person's name alone
    // now, with the consequence of a tap in its `accessibilityHint`. Nothing filled that hint in,
    // so this shipping screen announced "Maria, button" and said nothing about opening her years.
    getLifeline.mockImplementation((personId) => Promise.resolve(personId === 'p2' ? OVERVIEW_FOR_FATHER : OVERVIEW_WITH_FATHER));
    mockYearCalls();

    const tree = await mount();

    const face = tree.root.findByProps({ testID: 'people-rail-face-p2' });
    expect(face.props.accessibilityHint).toBe(TIMELINE_FACE_OPENS_YEARS_HINT_TEXT);
    expect(String(face.props.accessibilityHint).trim().length).toBeGreaterThan(0);
  });

  it('choosing the mother\'s line sends that path on the next year fetch', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();
    mockRealChain();

    const tree = await mount();

    const motherHalf = tree.root.findByProps({ testID: 'people-rail-mother-0' });
    expect(motherHalf.props.disabled).toBe(false); // a real chain, both parents recorded

    await act(async () => { motherHalf.props.onPress(); });
    await flush();

    tapYearRow(tree, 2019);
    await flush();

    expect(getLifelineYear).toHaveBeenCalledWith(null, 2019, expect.objectContaining({ path: ['mother'] }));
  });
});

// -------------------------------------------------------------------------------------------
// 033 T024 -- "Jump to a year" (FR-005), opened from the year in YearHeader.js.
// -------------------------------------------------------------------------------------------

describe('033 T024: "Jump to a year" (FR-005)', () => {
  async function openYearPage(tree) {
    tapYearRow(tree, 2019);
    await flush();
  }

  async function openJumpSheet(tree) {
    await openYearPage(tree);
    const yearTap = tree.root.findByProps({ testID: 'year-header-year' });
    await act(async () => { yearTap.props.onPress(); });
    await flush();
  }

  it('is not open on arrival at the year page', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();

    const tree = await mount();
    await openYearPage(tree);

    expect(tree.root.findAllByProps({ testID: 'jump-to-year-modal' })).toHaveLength(0);
  });

  it('opens from tapping the year in YearHeader, grouped by decade with counts', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();

    const tree = await mount();
    await openJumpSheet(tree);

    expect(tree.root.findAllByProps({ testID: 'jump-to-year-modal' }).length).toBeGreaterThan(0);
    // OVERVIEW's own two listed years, both in the 2010s, with their own momentCount.
    expect(tree.root.findAllByProps({ testID: 'jump-to-year-decade-2010' }).length).toBeGreaterThan(0);
    const year2018 = tree.root.findByProps({ testID: 'jump-to-year-2018' });
    expect(year2018.props.accessibilityLabel).toMatch(/2018.*3/);
  });

  it('jumping to a year closes the sheet and opens that year (the same reset cascade as the arrows)', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();

    const tree = await mount();
    await openJumpSheet(tree);

    const tile = tree.root.findByProps({ testID: 'jump-to-year-2018' });
    await act(async () => { tile.props.onPress(); });
    await flush();

    expect(tree.root.findAllByProps({ testID: 'jump-to-year-modal' })).toHaveLength(0);
    expect(shows(tree, /^2018$/)).toBe(true);
    expect(getLifelineYear).toHaveBeenCalledWith(null, 2018, expect.objectContaining({ view: 'highlights' }));
  });

  it('dismissing the sheet (backdrop) leaves the open year unchanged', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls();

    const tree = await mount();
    await openJumpSheet(tree);

    const backdrop = tree.root.findByProps({ testID: 'jump-to-year-backdrop' });
    await act(async () => { backdrop.props.onPress(); });
    await flush();

    expect(tree.root.findAllByProps({ testID: 'jump-to-year-modal' })).toHaveLength(0);
    expect(shows(tree, /^2019$/)).toBe(true);
  });
});

// -------------------------------------------------------------------------------------------
// 033 T026 -- Gateway.js, below the highlights at the start of a life (FR-017), and FR-022's
// person/line reset cascade exercised from Gateway's own parent choice. Completes User Story 5:
// "move between years three ways, switch person and parent line, and return."
// -------------------------------------------------------------------------------------------

describe('033 T026: Gateway -- the parents offered below the highlights (FR-017)', () => {
  const GATEWAY_FATHER = {
    personId: 'p2', name: 'Karim', avatar: null, birthYear: 1960, relationship: 'father', isSelf: false,
  };

  /** Like `mockYearCalls`, but the highlights read also carries a `gateway` -- `yearData.gateway`
   * is the server's own "start of a life" signal (see `Gateway.js`'s own header); nothing here
   * recomputes it from the years list. */
  function mockYearCallsWithGateway({ gateway = [GATEWAY_FATHER] } = {}) {
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      if (options.view === 'all') return Promise.resolve(ALL_YEAR);
      return Promise.resolve({ ...HIGHLIGHTS_YEAR, gateway });
    });
  }

  it('shows Gateway below the highlights when the year carries one', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCallsWithGateway();

    const tree = await mount();
    tapYearRow(tree, 2019);
    await flush();

    const ids = orderedTestIds(tree.toJSON());
    expect(ids).toContain('highlight-list');
    expect(ids).toContain('timeline-gateway');
    expect(ids.indexOf('highlight-list')).toBeLessThan(ids.indexOf('timeline-gateway'));
    expect(shows(tree, /Karim/)).toBe(true);
  });

  it('shows nothing where HIGHLIGHTS_YEAR\'s own gateway is empty -- every year but the start of a life', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCalls(); // HIGHLIGHTS_YEAR carries gateway: []

    const tree = await mount();
    tapYearRow(tree, 2019);
    await flush();

    expect(tree.root.findAllByProps({ testID: 'timeline-gateway' })).toHaveLength(0);
  });

  it('is never shown in Show all, even for a year that carries a gateway', async () => {
    getLifeline.mockResolvedValue(OVERVIEW);
    mockYearCallsWithGateway();

    const tree = await mount();
    tapYearRow(tree, 2019);
    await flush();
    const showAllBtn = tree.root.findByProps({ testID: 'highlight-list-show-all' });
    await act(async () => { showAllBtn.props.onPress(); });
    await flush();

    expect(tree.root.findAllByProps({ testID: 'show-all-list' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'timeline-gateway' })).toHaveLength(0);
  });

  it('choosing a parent runs the person-change reset cascade and lands on their own years list (FR-022, FR-017)', async () => {
    getLifeline.mockImplementation((personId) => Promise.resolve(personId === 'p2' ? OVERVIEW_FOR_FATHER : OVERVIEW_WITH_FATHER));
    mockYearCallsWithGateway();

    const tree = await mount();
    tapYearRow(tree, 2019);
    await flush();
    expect(getLifelineYear).toHaveBeenCalledWith(null, 2019, expect.objectContaining({ view: 'highlights' }));

    const branch = tree.root.findByProps({ testID: 'gateway-branch-p2' });
    await act(async () => { branch.props.onPress(); });
    await flush();

    // person changed: a new overview was fetched for the chosen parent.
    expect(getLifeline).toHaveBeenCalledWith('p2');
    // year/mode/focus/openEntryId cleared: no year page, no media, left stranded on 'year' view
    // with nothing to show -- back on the years list instead (data-model.md: "person changes
    // clear the year"), which is also the plain-English reading of "choosing a parent shows
    // their years".
    expect(tree.root.findAllByProps({ testID: 'year-list' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'year-media' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'year-loading' })).toHaveLength(0);
    expect(shows(tree, /^1995$/)).toBe(true); // OVERVIEW_FOR_FATHER's own listed year
    expect(shows(tree, /^Karim$/)).toBe(true); // PeopleRail's own caption, naming the new person
  });

  it('collapses a gateway parent who is the signed-in viewer to personId null, the same as PeopleRail\'s own face tap', async () => {
    // Looking at the father's own "start of a life", where the viewer themselves is the
    // recorded mother -- `gateway` carries the same `LifelinePersonResponse` shape a chain step
    // does (`isSelf` included), so this is a real case, not a hypothetical one.
    const SELF_AS_GATEWAY_PARENT = {
      personId: 'p1', name: 'Maria', avatar: null, birthYear: 1985, relationship: 'mother', isSelf: true,
    };
    getLifeline.mockImplementation((personId) => Promise.resolve(personId === 'p2' ? OVERVIEW_FOR_FATHER : OVERVIEW_WITH_FATHER));
    mockYearCallsWithGateway({ gateway: [SELF_AS_GATEWAY_PARENT] });

    const tree = await mount(); // personId null (self)
    await act(async () => {
      tree.root.findByProps({ testID: 'people-rail-face-p2' }).props.onPress(); // -> personId 'p2'
    });
    await flush();
    tapYearRow(tree, 1995); // OVERVIEW_FOR_FATHER's own listed year
    await flush();
    getLifeline.mockClear();

    const branch = tree.root.findByProps({ testID: 'gateway-branch-p1' });
    await act(async () => { branch.props.onPress(); });
    await flush();

    // Collapsed to the viewer's own self (null), never the literal 'p1' id -- the same
    // normalization `PeopleRail`'s own face tap already applies.
    expect(getLifeline).toHaveBeenCalledWith(null);
    expect(getLifeline).not.toHaveBeenCalledWith('p1');
  });

  it('checkpoint (User Story 5): switch person via Gateway, then switch back via PeopleRail, and return', async () => {
    getLifeline.mockImplementation((personId) => Promise.resolve(personId === 'p2' ? OVERVIEW_FOR_FATHER : OVERVIEW_WITH_FATHER));
    mockYearCallsWithGateway();

    const tree = await mount();
    tapYearRow(tree, 2019);
    await flush();

    await act(async () => {
      tree.root.findByProps({ testID: 'gateway-branch-p2' }).props.onPress();
    });
    await flush();
    expect(shows(tree, /^1995$/)).toBe(true);

    // Back to "You" -- the same face tap PeopleRail already drives (033 T023), now reached after
    // a Gateway crossing rather than a fresh mount.
    await act(async () => {
      tree.root.findByProps({ testID: 'people-rail-face-p1' }).props.onPress();
    });
    await flush();

    expect(getLifeline).toHaveBeenLastCalledWith(null);
    expect(shows(tree, /^2019$/)).toBe(true); // Maria's own years list again
  });
});
