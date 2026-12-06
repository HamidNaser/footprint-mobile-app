/**
 * 033 T009: `HighlightList`, `MomentRow`, `TripRow`, `LifeEventRow` -- the year page's default
 * view (FR-011): memory, trip and life-event rows with their reason, in the server's own order,
 * and "and N more memories from <year>" below them, only when N is above zero (FR-015).
 *
 * Display only -- no star/Hide/"Not for me" (Tasks 17/18) and no expand-to-read (Tasks 13/14)
 * are exercised or expected here; see each component's own header for that boundary.
 *
 * `DerivativeImage` is mocked the same way `YearList.test.js` already does it in this repo: a
 * bare host element that keeps the props it was given, so a test can tell "a thumbnail was
 * drawn" apart from "none was" without dragging in the real media-derivative poller.
 *
 * 033 T014: `MomentRow.js` now always mounts `MemoryPanel` under its own row once expanded,
 * which reaches `JournalApi` (-> `ApiClient.js` -> `@react-native-async-storage`, which cannot
 * load under jest) and `JournalEntryCard.js`'s `isOwnMemory` the moment this file is imported at
 * all. Mocked the same way `MemoryPanel.test.js` (T013) already does it.
 *
 * 033 T017: `MomentRow.js` now also imports `LifelineApi.js` directly (for star/Hide), which
 * reaches the same `ApiClient.js` -> `@react-native-async-storage` chain on its own, regardless
 * of `MemoryPanel`. Mocked wholesale, the same way `YearList.test.js`/`MomentRow.test.js` mock
 * it -- this file exercises none of star/Hide's own behaviour (that is `MomentRow.test.js`'s
 * job), so the mock never needs to resolve to anything.
 */
// `timelineModel.js` pulls in `timelineWording.js` only -- no API/async-storage chain here, so
// (unlike `YearList.test.js`) there is nothing else that needs mocking before these imports.
jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../../api/LifelineApi', () => ({
  setTimelineMark: jest.fn(),
  clearTimelineMark: jest.fn(),
  hideTrip: jest.fn(),
  unhideTrip: jest.fn(),
  dismissCandidate: jest.fn(),
  restoreCandidate: jest.fn(),
}));
jest.mock('../../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));
jest.mock('../../journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) =>
    !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId),
}));
jest.mock('../../media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import HighlightList from '../HighlightList';
import { reasonChipText } from '../MomentRow';
import {
  TIMELINE_HIGHLIGHTS_EMPTY_TEXT,
  TIMELINE_HIGHLIGHTS_EMPTY_HINT_TEXT,
  TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT,
  TIMELINE_NOT_FOR_ME_TEXT,
} from '../timelineWording';

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

function mount(props) {
  let tree;
  act(() => {
    tree = create(<HighlightList {...props} />);
  });
  return tree;
}

const moment = (overrides) => ({
  entryId: 'm1',
  date: '2019-01-03',
  text: 'Grandma told me how she met Grandpa',
  media: [],
  ...overrides,
});

const lifeEventHighlight = (overrides) => ({
  kind: 'event',
  moment: null,
  tripMembers: null,
  event: { type: 'life_event', date: '2019-04-14', precision: 'day', title: 'Our wedding — Amman' },
  reason: { kind: 'life_event', lifeEventType: 'married', dismissKey: null },
  ...overrides,
});

const tripHighlight = (overrides) => ({
  kind: 'event',
  moment: null,
  event: { type: 'trip', date: '2019-09-09', precision: 'day', title: 'Lisbon' },
  tripMembers: [
    { entryId: 't1', date: '2019-09-10', media: [{ id: 'tp1', thumbnailUrl: 'trip-thumb.jpg', kind: 'photo' }] },
  ],
  reason: { kind: 'life_event', lifeEventType: 'trip', tripTitle: 'Lisbon', dismissKey: 'trip:2019-09-09' },
  ...overrides,
});

const momentHighlight = (overrides) => ({
  kind: 'moment',
  event: null,
  tripMembers: null,
  moment: moment(),
  reason: { kind: 'story' },
  ...overrides,
});

describe('HighlightList (FR-011): rows and chips in server order', () => {
  it('renders a life event, a trip, then a moment, in exactly the order the server sent them', () => {
    const tree = mount({
      highlights: [lifeEventHighlight(), tripHighlight(), momentHighlight()],
      moreCount: 0,
      year: 2019,
    });

    const joined = texts(tree).join(' | ');
    const weddingAt = joined.indexOf('Our wedding');
    const tripAt = joined.indexOf('Trip to Lisbon');
    const momentAt = joined.indexOf('Grandma told me how she met Grandpa');

    expect(weddingAt).toBeGreaterThan(-1);
    expect(tripAt).toBeGreaterThan(weddingAt);
    expect(momentAt).toBeGreaterThan(tripAt);
  });

  it('preserves server order the other way round too -- order is never re-sorted here', () => {
    const tree = mount({
      highlights: [momentHighlight(), tripHighlight(), lifeEventHighlight()],
      moreCount: 0,
      year: 2019,
    });

    const joined = texts(tree).join(' | ');
    const momentAt = joined.indexOf('Grandma told me how she met Grandpa');
    const tripAt = joined.indexOf('Trip to Lisbon');
    const weddingAt = joined.indexOf('Our wedding');

    expect(momentAt).toBeGreaterThan(-1);
    expect(tripAt).toBeGreaterThan(momentAt);
    expect(weddingAt).toBeGreaterThan(tripAt);
  });

  it('shows each row\'s own reason chip, including a trip and a declared life event', () => {
    const tree = mount({
      highlights: [
        lifeEventHighlight(),
        tripHighlight(),
        momentHighlight({ moment: moment({ entryId: 'm2', text: "Eid at Aunt Huda's" }), reason: { kind: 'gathering', peopleCount: 9 } }),
        momentHighlight({ moment: moment({ entryId: 'm3', text: 'Graduated' }), reason: { kind: 'starred' } }),
      ],
      moreCount: 0,
      year: 2019,
    });

    const all = texts(tree);
    expect(all).toContain('Life event');
    expect(all).toContain('Trip');
    expect(all).toContain('A gathering of 9');
    expect(all).toContain('★ starred');
  });

  it('shows no reason chip on a moment with no reason signal', () => {
    const tree = mount({
      highlights: [momentHighlight({ moment: moment({ entryId: 'm4', text: 'Plain day' }), reason: null })],
      moreCount: 0,
      year: 2019,
    });

    expect(texts(tree)).not.toContain('Life event');
    expect(texts(tree)).not.toContain('Trip');
  });

  /**
   * 036 T030 fix round 1 (FR-031, SC-007): <b>a person's own year page is unchanged.</b>
   *
   * <p>
   * `MomentRow`/`TripRow` each took a second optional prop in that round, `placeName`, for Same
   * year's list, whose rows mix three people's memories and whose approved states draw the place
   * last on the meta line ("You · 8 Jan · Amman"). This list passes neither it nor `ownerName`,
   * and the rows must draw neither -- the point being that this is true <b>even when the data
   * carries a place</b>, which is the only version of the assertion that could fail if a later
   * change made the rows read `moment.location` for themselves instead of being told.
   * </p>
   */
  it('draws no owner and no place on its rows, even when the data carries one (FR-031)', () => {
    const where = { lat: 31.9, lng: 35.9, name: 'Zarqa' };
    const tree = mount({
      highlights: [
        momentHighlight({ moment: moment({ entryId: 'm9', location: where }) }),
        tripHighlight({
          tripMembers: [{
            entryId: 't9',
            date: '2019-09-10',
            location: where,
            media: [{ id: 'tp9', thumbnailUrl: 'trip-thumb.jpg', kind: 'photo' }],
          }],
        }),
        lifeEventHighlight(),
      ],
      moreCount: 0,
      year: 2019,
    });

    expect(texts(tree).join(' | ')).not.toContain('Zarqa');
    for (const testID of ['moment-row-place', 'trip-row-place', 'moment-row-owner', 'trip-row-owner']) {
      expect(tree.root.findAll((n) => n.props?.testID === testID)).toHaveLength(0);
    }
  });
});

describe('LifeEventRow (FR-011): "A life event has no picture and no controls"', () => {
  it('renders no thumbnail and no pressable control for a life-event-only list', () => {
    const tree = mount({ highlights: [lifeEventHighlight()], moreCount: 0, year: 2019 });

    expect(tree.root.findAllByType('DerivativeImage')).toHaveLength(0);
    expect(tree.root.findAllByType(TouchableOpacity)).toHaveLength(0);
  });

  it('carries no star/Hide/"Not for me" text when there is nothing to show one for', () => {
    // 033 T018 note: `tripHighlight()` dropped from this fixture -- once Tasks 17/18 landed,
    // a trip row always carries one of Hide (the owner) or "Not for me" (any other viewer),
    // so "neither ever shows" is no longer true of a highlights list that includes a trip.
    // This test's own purpose -- a life event and a plain ("story"-reason, no author known)
    // moment carry neither control -- still holds and is still exercised here.
    const tree = mount({
      highlights: [lifeEventHighlight(), momentHighlight()],
      moreCount: 0,
      year: 2019,
    });

    const all = texts(tree);
    expect(all).not.toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
    expect(all).not.toContain(TIMELINE_NOT_FOR_ME_TEXT);
  });
});

describe('the empty year (FR-011, prototype state "quiet")', () => {
  it('shows the empty-year text, and no "more" offer, when there are no highlights at all', () => {
    const tree = mount({ highlights: [], moreCount: 0, year: 2003 });

    const all = texts(tree);
    expect(all).toContain(TIMELINE_HIGHLIGHTS_EMPTY_TEXT);
    expect(all).toContain(TIMELINE_HIGHLIGHTS_EMPTY_HINT_TEXT);
    expect(all.some((t) => t.includes('more memories'))).toBe(false);
  });

  it('tolerates an absent highlights list the same way', () => {
    const tree = mount({ highlights: undefined, moreCount: 0, year: 2003 });
    expect(texts(tree)).toContain(TIMELINE_HIGHLIGHTS_EMPTY_TEXT);
  });
});

describe('"and N more memories from <year>" (FR-015)', () => {
  it('shows the offer when N is above zero', () => {
    const tree = mount({ highlights: [momentHighlight()], moreCount: 330, year: 2019 });
    expect(texts(tree)).toContain('and 330 more memories from 2019');
  });

  it('never shows the offer for zero -- "and 0 more" is never shown', () => {
    const tree = mount({ highlights: [momentHighlight()], moreCount: 0, year: 2019 });
    expect(texts(tree).some((t) => t.includes('more memories'))).toBe(false);
  });

  it('never shows the offer when moreCount is missing entirely', () => {
    const tree = mount({ highlights: [momentHighlight()], year: 2019 });
    expect(texts(tree).some((t) => t.includes('more memories'))).toBe(false);
  });
});

describe('reasonChipText (FR-011) -- the reason.kind vocabulary Tasks 17/18 build on', () => {
  it('maps every known reason.kind to its exact chip text', () => {
    expect(reasonChipText({ kind: 'starred' })).toBe('★ starred');
    expect(reasonChipText({ kind: 'story' })).toBe('Your story');
    expect(reasonChipText({ kind: 'first_visit' })).toBe('First visit');
    expect(reasonChipText({ kind: 'trip' })).toBe('Trip');
    expect(reasonChipText({ kind: 'life_event' })).toBe('Life event');
    expect(reasonChipText({ kind: 'gathering', peopleCount: 4 })).toBe('A gathering of 4');
  });

  it('answers empty for no reason, an unrecognised kind, or a gathering with no count', () => {
    expect(reasonChipText(null)).toBe('');
    expect(reasonChipText(undefined)).toBe('');
    expect(reasonChipText({})).toBe('');
    expect(reasonChipText({ kind: 'none' })).toBe('');
    expect(reasonChipText({ kind: 'gathering', peopleCount: 0 })).toBe('');
  });
});
