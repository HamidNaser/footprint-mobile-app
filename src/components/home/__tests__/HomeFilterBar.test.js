/**
 * 028 T012 -- HomeFilterBar: For You · Suggestions · Following (FR-003).
 * 037 T025: Suggestions is a real view now (Home renders SuggestionsView); the bar itself is
 * unchanged -- it only names and selects the three views, and none is labelled "coming soon".
 */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import HomeFilterBar from '../HomeFilterBar';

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

  // 039 T041 (FR-026)
  it('shows the waiting number on Suggestions, and nowhere else', async () => {
    const tree = await render({ suggestionsCount: 3 });
    expect(buttons(tree).map(label)).toEqual(['For You', 'Suggestions 3', 'Following']);
  });

  it('shows no number with none waiting or none readable', async () => {
    for (const suggestionsCount of [0, null, undefined]) {
      const tree = await render({ suggestionsCount });
      expect(buttons(tree).map(label)).toEqual(['For You', 'Suggestions', 'Following']);
    }
  });
});
