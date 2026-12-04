/**
 * 033 T018: "Not for me" / Undo, any OTHER viewer, on a trip row, a gathering memory, or a
 * memory whose `reason.kind === 'trip'` (FR-014, `029` FR-027), wired end-to-end through
 * `HighlightList.js` -> `MomentRow.js`/`TripRow.js`.
 *
 * Mocked the same way `HighlightList.test.js` already does it -- `LifelineApi` wholesale
 * (`dismissCandidate`/`restoreCandidate` added, this task's own two calls), `JournalApi`,
 * `JournalEntryCard`, `AudioPlayer`, `DerivativeImage` -- importing the real modules reaches
 * `ApiClient.js` -> `@react-native-async-storage`, which cannot load under jest.
 */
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
import { Text } from 'react-native';
import HighlightList from '../HighlightList';
import { dismissCandidate, restoreCandidate } from '../../../api/LifelineApi';
import { TIMELINE_NOT_FOR_ME_TEXT, TIMELINE_UNDO_TEXT, TIMELINE_CAPTION_SAVE_ERROR_TEXT } from '../timelineWording';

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

function rerender(tree, props) {
  act(() => {
    tree.update(<HighlightList {...props} />);
  });
}

const flushEffects = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

const moment = (overrides) => ({
  entryId: 'm1',
  date: '2019-01-03',
  text: 'Grandma told me how she met Grandpa',
  media: [],
  ...overrides,
});

const tripHighlight = (overrides) => ({
  kind: 'event',
  moment: null,
  event: { type: 'trip', date: '2019-09-09', precision: 'day', title: 'Lisbon' },
  tripMembers: [
    { entryId: 't1', date: '2019-09-10', media: [{ id: 'tp1', thumbnailUrl: 'trip-thumb.jpg', kind: 'photo' }] },
  ],
  reason: { kind: 'life_event', lifeEventType: 'trip', dismissKey: 'trip:2019-09-09' },
  ...overrides,
});

const gatheringHighlight = (overrides) => ({
  kind: 'moment',
  event: null,
  tripMembers: null,
  moment: moment({ entryId: 'm-gathering', text: "Eid at Aunt Huda's" }),
  reason: { kind: 'gathering', peopleCount: 9, dismissKey: 'gathering:m-gathering' },
  ...overrides,
});

const tripReasonMomentHighlight = (overrides) => ({
  kind: 'moment',
  event: null,
  tripMembers: null,
  moment: moment({ entryId: 'm-trip-reason', text: 'A January memory of a December trip' }),
  reason: { kind: 'trip', dismissKey: 'trip:2018-12-20' },
  ...overrides,
});

const storyHighlight = (overrides) => ({
  kind: 'moment',
  event: null,
  tripMembers: null,
  moment: moment({ entryId: 'm-story', text: 'An ordinary day' }),
  reason: { kind: 'story' },
  ...overrides,
});

describe('"Not for me" (FR-014): shown to any OTHER viewer only', () => {
  beforeEach(() => {
    dismissCandidate.mockReset();
    restoreCandidate.mockReset();
  });

  it('never shows "Not for me" on one\'s own Timeline (isOwnTimeline defaults true), even on a trip or a gathering', () => {
    const tree = mount({
      highlights: [tripHighlight(), gatheringHighlight(), tripReasonMomentHighlight()],
      moreCount: 0,
      year: 2019,
    });

    expect(texts(tree)).not.toContain(TIMELINE_NOT_FOR_ME_TEXT);
  });

  it('shows "Not for me" on a trip row for any other viewer', () => {
    const tree = mount({
      highlights: [tripHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    });

    expect(tree.root.findByProps({ testID: 'trip-row-not-for-me' })).toBeTruthy();
    expect(texts(tree)).toContain(TIMELINE_NOT_FOR_ME_TEXT);
  });

  it('shows "Not for me" on a gathering memory for any other viewer', () => {
    const tree = mount({
      highlights: [gatheringHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    });

    expect(tree.root.findByProps({ testID: 'moment-row-not-for-me' })).toBeTruthy();
  });

  it('shows "Not for me" on a memory whose reason is "Trip" for any other viewer', () => {
    const tree = mount({
      highlights: [tripReasonMomentHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    });

    expect(tree.root.findByProps({ testID: 'moment-row-not-for-me' })).toBeTruthy();
  });

  it('never shows "Not for me" on a plain ("story"-reason) memory, even for another viewer', () => {
    const tree = mount({
      highlights: [storyHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    });

    expect(tree.root.findAllByProps({ testID: 'moment-row-not-for-me' })).toHaveLength(0);
    expect(texts(tree)).not.toContain(TIMELINE_NOT_FOR_ME_TEXT);
  });
});

describe('dismissing a trip row (FR-014, "the dismissal MUST be on the row, not behind a menu")', () => {
  beforeEach(() => {
    dismissCandidate.mockReset();
    restoreCandidate.mockReset();
  });

  it('calls dismissCandidate with the trip\'s own dismissKey and the Timeline\'s personId, and shows Undo right in its place', async () => {
    dismissCandidate.mockResolvedValueOnce();
    const tree = mount({
      highlights: [tripHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
      personId: 'dad-1',
    });

    const notForMe = tree.root.findByProps({ testID: 'trip-row-not-for-me' });
    await act(async () => { notForMe.props.onPress(); });
    await flushEffects();

    expect(dismissCandidate).toHaveBeenCalledWith('trip:2019-09-09', 'dad-1');
    expect(tree.root.findAllByProps({ testID: 'trip-row-not-for-me' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'trip-row-undo' })).toBeTruthy();
    expect(texts(tree)).toContain(TIMELINE_UNDO_TEXT);
  });

  it('tapping Undo calls restoreCandidate with the same key and brings "Not for me" back', async () => {
    dismissCandidate.mockResolvedValueOnce();
    restoreCandidate.mockResolvedValueOnce();
    const tree = mount({
      highlights: [tripHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'trip-row-not-for-me' }).props.onPress();
    });
    await flushEffects();

    await act(async () => {
      tree.root.findByProps({ testID: 'trip-row-undo' }).props.onPress();
    });
    await flushEffects();

    expect(restoreCandidate).toHaveBeenCalledWith('trip:2019-09-09');
    expect(tree.root.findByProps({ testID: 'trip-row-not-for-me' })).toBeTruthy();
  });

  it('a failed dismiss says so and leaves "Not for me" in place (FR-027)', async () => {
    dismissCandidate.mockRejectedValueOnce(new Error('boom'));
    const tree = mount({
      highlights: [tripHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'trip-row-not-for-me' }).props.onPress();
    });
    await flushEffects();

    expect(texts(tree)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);
    expect(tree.root.findByProps({ testID: 'trip-row-not-for-me' })).toBeTruthy();
    expect(tree.root.findAllByProps({ testID: 'trip-row-undo' })).toHaveLength(0);
  });
});

describe('dismissing a memory (gathering or "Trip"-reason)', () => {
  beforeEach(() => {
    dismissCandidate.mockReset();
    restoreCandidate.mockReset();
  });

  it('dismissing a gathering memory calls dismissCandidate and shows Undo in place of "Not for me"', async () => {
    dismissCandidate.mockResolvedValueOnce();
    const tree = mount({
      highlights: [gatheringHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
      personId: 'dad-1',
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'moment-row-not-for-me' }).props.onPress();
    });
    await flushEffects();

    expect(dismissCandidate).toHaveBeenCalledWith('gathering:m-gathering', 'dad-1');
    // The row collapses to the full placeholder (FR-027: "in its place") while the re-fetched
    // `reason` still names the exact pick just dismissed -- this test never re-renders with new
    // `highlights`, so the prop is unchanged and the placeholder is what shows.
    expect(tree.root.findByProps({ testID: 'moment-row-dismissed-placeholder' })).toBeTruthy();
    expect(texts(tree)).toContain(TIMELINE_UNDO_TEXT);
    expect(tree.root.findAllByProps({ testID: 'moment-row-not-for-me' })).toHaveLength(0);
  });

  it('Undo on a dismissed memory calls restoreCandidate with its own dismissKey', async () => {
    dismissCandidate.mockResolvedValueOnce();
    restoreCandidate.mockResolvedValueOnce();
    const tree = mount({
      highlights: [tripReasonMomentHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'moment-row-not-for-me' }).props.onPress();
    });
    await flushEffects();

    await act(async () => {
      tree.root.findByProps({ testID: 'moment-row-undo' }).props.onPress();
    });
    await flushEffects();

    expect(restoreCandidate).toHaveBeenCalledWith('trip:2018-12-20');
    expect(tree.root.findByProps({ testID: 'moment-row-not-for-me' })).toBeTruthy();
  });

  it('a failed dismiss on a memory says so and leaves "Not for me" in place, never Undo (FR-027)', async () => {
    dismissCandidate.mockRejectedValueOnce(new Error('boom'));
    const tree = mount({
      highlights: [gatheringHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'moment-row-not-for-me' }).props.onPress();
    });
    await flushEffects();

    expect(texts(tree)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);
    expect(tree.root.findByProps({ testID: 'moment-row-not-for-me' })).toBeTruthy();
    expect(tree.root.findAllByProps({ testID: 'moment-row-undo' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'moment-row-dismissed-placeholder' })).toHaveLength(0);
  });
});

describe('Undo survives the dismissed item leaving the refetched year (FR-014, `029` FR-027)', () => {
  beforeEach(() => {
    dismissCandidate.mockReset();
    restoreCandidate.mockReset();
  });

  it('keeps offering Undo, in HighlightList\'s own placeholder, once a refetch drops the trip from `highlights` entirely', async () => {
    dismissCandidate.mockResolvedValueOnce();
    const props = {
      highlights: [tripHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    };
    const tree = mount(props);

    await act(async () => {
      tree.root.findByProps({ testID: 'trip-row-not-for-me' }).props.onPress();
    });
    await flushEffects();

    // Simulate the drop-and-refetch (T005/T017's own `onAfterWrite` -> `dropAndRefetchYear`):
    // the year reloads with the dismissed trip gone outright, the guaranteed case for a trip
    // (`contracts/lifeline-trips-and-dismissal.md`, 029) -- `TripRow` itself unmounts, taking
    // its own `isDismissed` state with it.
    rerender(tree, { ...props, highlights: [] });

    expect(tree.root.findAllByProps({ testID: 'trip-row-dismissed-placeholder' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'highlight-list-dismissed-placeholder' })).toBeTruthy();
    expect(texts(tree)).toContain(TIMELINE_NOT_FOR_ME_TEXT);
    expect(texts(tree)).toContain(TIMELINE_UNDO_TEXT);
  });

  it('the surviving Undo still calls restoreCandidate with the trip\'s own key', async () => {
    dismissCandidate.mockResolvedValueOnce();
    restoreCandidate.mockResolvedValueOnce();
    const props = {
      highlights: [tripHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    };
    const tree = mount(props);

    await act(async () => {
      tree.root.findByProps({ testID: 'trip-row-not-for-me' }).props.onPress();
    });
    await flushEffects();

    rerender(tree, { ...props, highlights: [] });

    await act(async () => {
      tree.root.findByProps({ testID: 'highlight-list-dismissed-undo' }).props.onPress();
    });
    await flushEffects();

    expect(restoreCandidate).toHaveBeenCalledWith('trip:2019-09-09');
    // Undone: the tracked dismissal is gone, and there is nothing left in `highlights` for it
    // to show on any row either.
    expect(tree.root.findAllByProps({ testID: 'highlight-list-dismissed-placeholder' })).toHaveLength(0);
  });

  it('does not double up the placeholder when the highlight is still present under another reason', async () => {
    dismissCandidate.mockResolvedValueOnce();
    const props = {
      highlights: [gatheringHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    };
    const tree = mount(props);

    await act(async () => {
      tree.root.findByProps({ testID: 'moment-row-not-for-me' }).props.onPress();
    });
    await flushEffects();

    // The refetch keeps the same memory, now re-picked under "starred" instead of "gathering"
    // (FR-027: "stays among their highlights only if another reason still picks it") -- the
    // row itself is still mounted (same entryId), so it is the one that shows Undo, not
    // `HighlightList`'s own second-layer placeholder.
    const stillPresent = gatheringHighlight({ reason: { kind: 'starred' } });
    rerender(tree, { ...props, highlights: [stillPresent] });

    expect(tree.root.findAllByProps({ testID: 'highlight-list-dismissed-placeholder' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'moment-row-inline-undo' })).toBeTruthy();
  });

  it('a new year (or person) never carries a previous year\'s dismissal forward', async () => {
    dismissCandidate.mockResolvedValueOnce();
    const props = {
      highlights: [tripHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: false,
    };
    const tree = mount(props);

    await act(async () => {
      tree.root.findByProps({ testID: 'trip-row-not-for-me' }).props.onPress();
    });
    await flushEffects();

    rerender(tree, { ...props, highlights: [], year: 2020 });

    expect(tree.root.findAllByProps({ testID: 'highlight-list-dismissed-placeholder' })).toHaveLength(0);
  });
});

describe('a trip and a gathering never carry both "Not for me" and Hide at once', () => {
  it('a trip row on one\'s own Timeline carries Hide, never "Not for me"', () => {
    const tree = mount({
      highlights: [tripHighlight()],
      moreCount: 0,
      year: 2019,
      isOwnTimeline: true,
    });

    expect(tree.root.findAllByProps({ testID: 'trip-row-not-for-me' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'trip-row-hide' })).toBeTruthy();
  });
});
