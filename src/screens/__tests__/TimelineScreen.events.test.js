/**
 * 013 fix T8 -- Events no longer live on the Timeline tab. T065 put a "Timeline | Events"
 * switch here; the owner decided Events do not belong on Timeline, so the switch, the Events
 * pane and the upcoming-events call are gone. Events are reached from Home's calendar icon, which
 * opens the stand-alone `Events` screen instead.
 *
 * 033 T011: `TimelineScreen.js` was rewritten wholesale as the container of `data-model.md`
 * (FR-001: opens on the list of years; FR-028: none of the old screen's removed content --
 * including its "Your Nth year" header, this test file's own prior assertion -- may appear).
 * This file's own job stays the same (prove Events-tab-only content is nowhere on the Timeline,
 * including behind a stale `{ view: 'events' }` route param), re-pointed at the new UI's actual
 * text rather than the old screen's.
 *
 * `LifelineApi` is mocked so this file controls what Timeline shows; `DerivativeImage` and
 * `VideoThumbnail` are stood in for the same way every other Timeline component test in this
 * repo already does it (`YearList.test.js`, `YearMedia.test.js`, `HighlightList.test.js`).
 *
 * 033 T014: `JournalApi`/`JournalEntryCard`/`AudioPlayer`/`useAuth` are mocked for the same
 * reason `TimelineScreen.years.test.js` now mocks them -- `MomentRow.js` reaches all four the
 * moment this screen is imported, regardless of whether this file's own (empty-highlights)
 * fixtures ever expand a row.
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
import { getLifeline, getLifelineYear } from '../../api/LifelineApi';
import TimelineScreen from '../TimelineScreen';

const OVERVIEW = {
  person: { personId: 'p1', isSelf: true, name: 'You' },
  years: [{ year: 1990, momentCount: 2, isBirthYear: false, previewMedia: [] }],
  lineage: [{ personId: 'p1', isSelf: true, name: 'You', avatar: null }],
};

const YEAR_DETAIL = { highlights: [], moreCount: 0, caption: null, gateway: [] };

function texts(tree) {
  return tree.root.findAllByType('Text').map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const shows = (tree, pattern) => texts(tree).some((t) => pattern.test(t));

async function mount(props) {
  let tree;
  getLifeline.mockResolvedValue(OVERVIEW);
  getLifelineYear.mockResolvedValue(YEAR_DETAIL);
  await act(async () => {
    tree = create(<TimelineScreen navigation={{ navigate: jest.fn() }} {...props} />);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return tree;
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifelineYear.mockReset();
});

describe('TimelineScreen (013 fix T8 -- Events removed)', () => {
  it('has no Events switch and never asks for events', async () => {
    const tree = await mount();

    expect(shows(tree, /^Events$/)).toBe(false);
    // The old switch's own label -- neither segment of it is on screen any more, "Timeline"
    // now being the screen's plain brand text rather than one side of a toggle.
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Events' })).toHaveLength(0);
  });

  it("ignores a stale { view: 'events' } route param: still the Timeline years list, still no events", async () => {
    const tree = await mount({ route: { params: { view: 'events' } } });

    expect(shows(tree, /^Timeline$/)).toBe(true); // the years list' own brand text (FR-001)
    expect(shows(tree, /^No events yet/)).toBe(false);
    expect(shows(tree, /^Events$/)).toBe(false);
  });

  it('opens on the years list (FR-001), not a year page', async () => {
    const tree = await mount();

    expect(shows(tree, /^Timeline$/)).toBe(true);
    expect(shows(tree, /^1990$/)).toBe(true); // the year row itself
    // Nothing of the year page is on screen yet -- no year has been tapped.
    expect(tree.root.findAllByProps({ testID: 'year-media' })).toHaveLength(0);
  });

  it('tapping the year shows its header and the pinned photo area, still no Events anywhere', async () => {
    let tree = await mount();

    await act(async () => {
      tree.root.findByProps({ testID: 'year-row-1990' }).props.onPress();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(shows(tree, /^1990$/)).toBe(true); // YearHeader's own year text
    expect(tree.root.findAllByProps({ testID: 'year-media' }).length).toBeGreaterThan(0);
    expect(shows(tree, /^Events$/)).toBe(false);
  });

  it('shows the years list\'s own empty state when there are no years, with no Events switch', async () => {
    getLifeline.mockResolvedValue({ person: { personId: 'p1', isSelf: true }, years: [], lineage: [] });
    let tree;
    await act(async () => {
      tree = create(<TimelineScreen navigation={{ navigate: jest.fn() }} />);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(shows(tree, /Years appear here as entries are added\./)).toBe(true);
    expect(shows(tree, /^Events$/)).toBe(false);
  });
});
