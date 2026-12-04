/**
 * 033 T017: star, Hide/"Show in highlights" and the "hidden from highlights" badge, the
 * viewer's own memory only (FR-012), and failure handling (FR-027).
 *
 * `JournalEntryCard` is mocked the same way `MemoryPanel.test.js` already does it: a
 * reimplementation of the real `isOwnMemory`'s own truthy-id-match rule, so "own vs not own"
 * below still exercises real logic rather than a stub that always answers one way, without
 * pulling in `MemoryRouteMap`/`react-native-maps` and the rest of the real module's heavy
 * siblings.
 *
 * `LifelineApi` is mocked wholesale, the same way `YearList.test.js` mocks it -- importing the
 * real module reaches `ApiClient.js` -> `@react-native-async-storage`, which cannot load under
 * jest.
 *
 * `JournalApi` and `AudioPlayer` are mocked the same way `MemoryPanel.test.js`/
 * `ShowAllList.test.js` already do: `MomentRow` always mounts `MemoryPanel` once `expanded` is
 * true, which otherwise reaches both.
 */
jest.mock('../../journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) =>
    !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId),
}));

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

jest.mock('../../media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});

jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import MomentRow from '../MomentRow';
import { setTimelineMark, clearTimelineMark } from '../../../api/LifelineApi';
import {
  TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT,
  TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT,
  TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT,
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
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
    tree = create(<MomentRow {...props} />);
  });
  return tree;
}

const flushEffects = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

const moment = (overrides) => ({
  entryId: 'e1',
  date: '2019-05-05',
  text: 'Day out',
  authorId: 'viewer-1',
  ...overrides,
});

describe('MomentRow star and Hide (033 T017, FR-012)', () => {
  beforeEach(() => {
    setTimelineMark.mockReset();
    clearTimelineMark.mockReset();
  });

  it('shows star and Hide only on the viewer\'s own memory, with no menu', () => {
    const tree = mount({ moment: moment(), currentUserId: 'viewer-1' });

    expect(tree.root.findByProps({ testID: 'moment-row-star' })).toBeTruthy();
    expect(texts(tree)).toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
  });

  it('carries neither control on a relative\'s row (a memory the viewer did not author)', () => {
    const tree = mount({ moment: moment({ authorId: 'relative-9' }), currentUserId: 'viewer-1' });

    expect(tree.root.findAllByProps({ testID: 'moment-row-star' })).toHaveLength(0);
    expect(texts(tree)).not.toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
    expect(texts(tree)).not.toContain(TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT);
  });

  it('carries neither control when currentUserId is absent', () => {
    const tree = mount({ moment: moment() });

    expect(tree.root.findAllByProps({ testID: 'moment-row-star' })).toHaveLength(0);
  });

  it('a memory authored by the viewer still carries the controls even on a relative\'s Timeline -- FR-012 is per-memory, not per-Timeline (see MomentRow.js header)', () => {
    // The row itself takes no personId/isOwnTimeline prop at all -- this test exists to pin
    // down that omission is deliberate: a memory the viewer wrote keeps its own star/Hide no
    // matter whose Timeline is currently open, exactly as the web's own, released MomentRow.jsx
    // behaves (its own test renders this with personId="dad" and still expects the controls).
    const tree = mount({ moment: moment({ authorId: 'viewer-1' }), currentUserId: 'viewer-1' });

    expect(tree.root.findByProps({ testID: 'moment-row-star' })).toBeTruthy();
  });

  it('stars a memory in one click, with no error once the write resolves', async () => {
    setTimelineMark.mockResolvedValueOnce();
    const tree = mount({ moment: moment(), currentUserId: 'viewer-1' });

    const star = tree.root.findByProps({ testID: 'moment-row-star' });
    await act(async () => { star.props.onPress(); });
    await flushEffects();

    expect(setTimelineMark).toHaveBeenCalledWith('e1', 'starred');
    // Success clears the row's own optimistic override and defers back to `moment.mark` --
    // which this isolated unit test's own `moment()` prop never carries, since nothing here
    // re-fetches it (that is `onAfterWrite`'s job, exercised in its own test below). No error,
    // either way: the write itself did succeed.
    expect(tree.root.findAllByProps({ testID: 'moment-row-mark-error' })).toHaveLength(0);
  });

  it('shows the star filled in while the write is still in flight (optimistic)', async () => {
    let resolveWrite;
    setTimelineMark.mockImplementationOnce(() => new Promise((resolve) => { resolveWrite = resolve; }));
    const tree = mount({ moment: moment(), currentUserId: 'viewer-1' });

    const star = tree.root.findByProps({ testID: 'moment-row-star' });
    act(() => { star.props.onPress(); });

    expect(tree.root.findByProps({ testID: 'moment-row-star' }).findByType(Text).props.children).toBe('★');

    await act(async () => { resolveWrite(); await flushEffects(); });
  });

  it('un-stars an already-starred memory', async () => {
    clearTimelineMark.mockResolvedValueOnce();
    const tree = mount({ moment: moment({ mark: 'starred' }), currentUserId: 'viewer-1' });

    expect(tree.root.findByProps({ testID: 'moment-row-star' }).findByType(Text).props.children).toBe('★');

    const star = tree.root.findByProps({ testID: 'moment-row-star' });
    await act(async () => { star.props.onPress(); });
    await flushEffects();

    expect(clearTimelineMark).toHaveBeenCalledWith('e1');
  });

  it('hides a memory in one click', async () => {
    setTimelineMark.mockResolvedValueOnce();
    const tree = mount({ moment: moment(), currentUserId: 'viewer-1' });

    const hide = tree.root.findByProps({ testID: 'moment-row-hide' });
    await act(async () => { hide.props.onPress(); });
    await flushEffects();

    expect(setTimelineMark).toHaveBeenCalledWith('e1', 'hidden');
  });

  it('shows "Show in highlights" on an already-hidden row, which clears the mark', async () => {
    clearTimelineMark.mockResolvedValueOnce();
    const tree = mount({ moment: moment({ mark: 'hidden' }), currentUserId: 'viewer-1' });

    expect(texts(tree)).not.toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
    expect(texts(tree)).toContain(TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT);

    const show = tree.root.findByProps({ testID: 'moment-row-show' });
    await act(async () => { show.props.onPress(); });
    await flushEffects();

    expect(clearTimelineMark).toHaveBeenCalledWith('e1');
  });

  it('shows the "hidden from highlights" badge for the owner on a hidden row', () => {
    const tree = mount({ moment: moment({ mark: 'hidden' }), currentUserId: 'viewer-1' });

    expect(texts(tree)).toContain(TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT);
  });

  it('carries no badge on a hidden row that is not the viewer\'s own', () => {
    const tree = mount({ moment: moment({ mark: 'hidden', authorId: 'relative-9' }), currentUserId: 'viewer-1' });

    expect(texts(tree)).not.toContain(TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT);
  });

  it('calls onAfterWrite once a star write succeeds', async () => {
    setTimelineMark.mockResolvedValueOnce();
    const onAfterWrite = jest.fn();
    const tree = mount({ moment: moment(), currentUserId: 'viewer-1', onAfterWrite });

    const star = tree.root.findByProps({ testID: 'moment-row-star' });
    await act(async () => { star.props.onPress(); });
    await flushEffects();

    expect(onAfterWrite).toHaveBeenCalledTimes(1);
  });

  it('a failed star says so and reverts the row to its pre-attempt state (FR-027)', async () => {
    setTimelineMark.mockRejectedValueOnce(new Error('boom'));
    const onAfterWrite = jest.fn();
    const tree = mount({ moment: moment(), currentUserId: 'viewer-1', onAfterWrite });

    const star = tree.root.findByProps({ testID: 'moment-row-star' });
    await act(async () => { star.props.onPress(); });
    await flushEffects();

    expect(texts(tree)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);
    // Reverted: not left showing starred, since the moment's own `mark` was never starred.
    expect(tree.root.findByProps({ testID: 'moment-row-star' }).findByType(Text).props.children).toBe('☆');
    expect(onAfterWrite).not.toHaveBeenCalled();
  });

  it('a failed Hide says so and leaves the row unchanged (FR-027)', async () => {
    setTimelineMark.mockRejectedValueOnce(new Error('boom'));
    const tree = mount({ moment: moment(), currentUserId: 'viewer-1' });

    const hide = tree.root.findByProps({ testID: 'moment-row-hide' });
    await act(async () => { hide.props.onPress(); });
    await flushEffects();

    expect(texts(tree)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);
    // Still offering Hide, not Show -- the row never actually became hidden.
    expect(texts(tree)).toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
    expect(tree.root.findAllByProps({ testID: 'moment-row-hidden-badge' })).toHaveLength(0);
  });

  it('a failed un-star reverts to showing starred, not unstarred (pre-attempt state, not a fixed default)', async () => {
    clearTimelineMark.mockRejectedValueOnce(new Error('boom'));
    const tree = mount({ moment: moment({ mark: 'starred' }), currentUserId: 'viewer-1' });

    const star = tree.root.findByProps({ testID: 'moment-row-star' });
    await act(async () => { star.props.onPress(); });
    await flushEffects();

    expect(tree.root.findByProps({ testID: 'moment-row-star' }).findByType(Text).props.children).toBe('★');
    expect(texts(tree)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);
  });
});
