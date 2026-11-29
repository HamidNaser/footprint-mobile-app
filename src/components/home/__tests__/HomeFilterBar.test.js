/** 028 T012 -- HomeFilterBar: For You · Suggestions · Following (FR-003). */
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

  it('calls onChange with the tapped view', async () => {
    const onChange = jest.fn();
    const tree = await render({ onChange });
    const [, suggestions, following] = buttons(tree);
    await act(async () => suggestions.props.onPress());
    await act(async () => following.props.onPress());
    expect(onChange.mock.calls).toEqual([['suggestions'], ['following']]);
  });
});
