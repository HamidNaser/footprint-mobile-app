/**
 * 028 T012 -- HomeFilterBar: For You · Suggestions · Following (FR-003).
 * 037 T025: Suggestions is a real view now (Home renders SuggestionsView); the bar itself is
 * unchanged -- it only names and selects the three views, and none is labelled "coming soon".
 *
 * 068 T037 (US3, FR-013) -- failing tests ahead of T038: the Suggestions tab's waiting count
 * moves off the visible label (no more "Suggestions 3") and onto a red `NotificationBadge`
 * instead, same family as the Journal header's photos icon (`JournalScreen.photosIcon.test.js`,
 * 068 T029/T030). `NotificationBadge`'s own `count` prop reads as `propCount ?? unreadNotificationCount`
 * -- so naively forwarding a `null`/`undefined` `suggestionsCount` straight through would silently
 * show the *unrelated* realtime notification count instead of no badge at all. Every "no badge"
 * case below sets `unreadNotificationCount` to something else nonzero first, so a badge showing
 * *that* number would be caught rather than mistaken for the correct empty state. `useWaitingCount`
 * (what actually computes `suggestionsCount` -- requests plus Hub questions, `useWaitingCount.js`,
 * `useWaitingCount.test.js`) is untouched by this task; these tests only pin how the number already
 * computed is *drawn*.
 *
 * 068 T038: the two 039 T041 tests below this comment ("shows the waiting number on Suggestions" /
 * "shows no number...") asserted the *old* inline-text contract ("Suggestions 3") and are updated
 * here, alongside the implementation, to the new NotificationBadge-based one.
 */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import HomeFilterBar from '../HomeFilterBar';
import { NotificationBadge } from '../../common/NotificationBadge';

jest.mock('../../../context', () => {
  const useRealtime = jest.fn(() => ({ isConnected: true, unreadNotificationCount: 0, notifications: [] }));
  return { __esModule: true, useRealtime };
});

import { useRealtime } from '../../../context';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<HomeFilterBar onChange={() => {}} {...props} />);
  });
  return tree;
};
const buttons = (tree) => tree.root.findAllByType(TouchableOpacity);
const label = (node) => node.findAllByType(Text).map((t) => t.props.children).join('');

describe('HomeFilterBar', () => {
  it('shows the three views in order', async () => {
    const tree = await render();
    expect(buttons(tree).map(label)).toEqual(['For You', 'Suggestions', 'Following']);
  });

  it('selects For You by default, and marks it for accessibility', async () => {
    const tree = await render();
    expect(buttons(tree).map((b) => b.props.accessibilityState.selected)).toEqual([true, false, false]);
  });

  it('marks the value it is given as selected', async () => {
    const tree = await render({ value: 'following' });
    expect(buttons(tree).map((b) => b.props.accessibilityState.selected)).toEqual([false, false, true]);
  });

  it('labels no view as coming soon (037: Suggestions is real; Following says so on Home, not here)', async () => {
    const tree = await render();
    buttons(tree).map(label).forEach((text) => expect(text).not.toMatch(/soon/i));
  });

  it('marks Suggestions as selected when Home is showing it', async () => {
    const tree = await render({ value: 'suggestions' });
    expect(buttons(tree).map((b) => b.props.accessibilityState.selected)).toEqual([false, true, false]);
  });

  it('calls onChange with the tapped view', async () => {
    const onChange = jest.fn();
    const tree = await render({ onChange });
    const [, suggestions, following] = buttons(tree);
    await act(async () => suggestions.props.onPress());
    await act(async () => following.props.onPress());
    expect(onChange.mock.calls).toEqual([['suggestions'], ['following']]);
  });

  // 039 T041 (FR-026); 068 T038: the count now lives on a NotificationBadge, not the label text
  // -- so the plain label stays "Suggestions" even with a count, and the number shows up as its
  // own text node (hence `label`, which concatenates every Text child, now reads "Suggestions3").
  it('shows the waiting number on Suggestions, and nowhere else', async () => {
    const tree = await render({ suggestionsCount: 3 });
    const [forYou, , following] = buttons(tree);
    const suggestions = suggestionsButton(tree);
    expect(label(forYou)).toBe('For You');
    expect(label(following)).toBe('Following');
    expect(textsIn(suggestions)).toContain('Suggestions');
    expect(textsIn(suggestions)).not.toContain('Suggestions 3');
    const badges = suggestions.findAllByType(NotificationBadge);
    expect(badges).toHaveLength(1);
    expect(badges[0].props.count).toBe(3);
  });

  it('shows no number with none waiting or none readable', async () => {
    for (const suggestionsCount of [0, null, undefined]) {
      const tree = await render({ suggestionsCount });
      expect(buttons(tree).map(label)).toEqual(['For You', 'Suggestions', 'Following']);
    }
  });
});

// ---------------------------------------------------------------------------
// 068 T037 (US3, FR-013, Acceptance Scenario US3.5) -- a red NotificationBadge replaces the
// inline count. T038 implements this; these tests are RED until then.
// ---------------------------------------------------------------------------

const suggestionsButton = (tree) => buttons(tree)[1];

/** Every string a node renders, flattened -- children may be an array of fragments. */
const textsIn = (node) =>
  node
    .findAllByType(Text)
    .flatMap((t) => (Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children]))
    .filter((value) => typeof value === 'string');

/** Every numeric string a node renders -- the only shape a `NotificationBadge` count ever takes. */
const numericTextsIn = (node) => textsIn(node).filter((value) => /^\d+\+?$/.test(value));

beforeEach(() => {
  useRealtime.mockReturnValue({ isConnected: true, unreadNotificationCount: 0, notifications: [] });
});

describe('068 T037: the Suggestions badge moves off the label and onto a NotificationBadge (US3, FR-013)', () => {
  it('shows a NotificationBadge carrying the count, and the visible label is plain "Suggestions"', async () => {
    const tree = await render({ suggestionsCount: 3 });
    const suggestions = suggestionsButton(tree);

    expect(textsIn(suggestions)).toContain('Suggestions');
    expect(textsIn(suggestions)).not.toContain('Suggestions 3');
    expect(numericTextsIn(suggestions)).toContain('3');

    const badges = suggestions.findAllByType(NotificationBadge);
    expect(badges).toHaveLength(1);
    expect(badges[0].props.count).toBe(3);
  });

  it('shows no badge and no stray number when nothing is waiting (0)', async () => {
    // A nonzero, unrelated realtime count: if the badge ever coalesced a falsy suggestionsCount
    // straight into NotificationBadge's own `propCount ?? unreadNotificationCount`, this is the
    // number that would wrongly show.
    useRealtime.mockReturnValue({ isConnected: true, unreadNotificationCount: 9, notifications: [] });
    const tree = await render({ suggestionsCount: 0 });
    const suggestions = suggestionsButton(tree);

    expect(numericTextsIn(suggestions)).toHaveLength(0);
    expect(textsIn(suggestions)).not.toContain('9');
  });

  it.each([null, undefined])(
    'shows no badge, and never leaks the unrelated realtime count, when the count cannot be read (%p)',
    async (suggestionsCount) => {
      useRealtime.mockReturnValue({ isConnected: true, unreadNotificationCount: 7, notifications: [] });
      const tree = await render({ suggestionsCount });
      const suggestions = suggestionsButton(tree);

      expect(numericTextsIn(suggestions)).toHaveLength(0);
      expect(textsIn(suggestions)).not.toContain('7');
    },
  );

  it('draws exactly the count it is given -- what is counted (requests + Hub questions) is useWaitingCount\'s job, not this component\'s', async () => {
    const tree = await render({ suggestionsCount: 7 });
    const suggestions = suggestionsButton(tree);
    expect(numericTextsIn(suggestions)).toEqual(['7']);
  });

  it('keeps the count in the accessibility label, even though the visible text no longer shows it', async () => {
    const tree = await render({ suggestionsCount: 3 });
    const suggestions = suggestionsButton(tree);

    expect(suggestions.props.accessibilityLabel).toEqual(expect.stringContaining('3'));
    expect(textsIn(suggestions)).not.toContain('Suggestions 3');
  });

  it('the accessibility label carries no stray number at 0, null, or unreadable', async () => {
    for (const suggestionsCount of [0, null, undefined]) {
      const tree = await render({ suggestionsCount });
      const suggestions = suggestionsButton(tree);
      expect(suggestions.props.accessibilityLabel || 'Suggestions').not.toMatch(/\d/);
    }
  });
});
