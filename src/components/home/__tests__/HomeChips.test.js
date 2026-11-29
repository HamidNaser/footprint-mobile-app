/** 028 T012 -- HomeChips: All · Family · Friends · ★ Favorites (FR-001). */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import HomeChips from '../HomeChips';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<HomeChips value="all" onChange={() => {}} {...props} />);
  });
  return tree;
};
const buttons = (tree) => tree.root.findAllByType(TouchableOpacity);
const label = (node) => node.findAllByType(Text).map((t) => t.props.children).join('');

describe('HomeChips', () => {
  it('shows the four chips in order', async () => {
    const tree = await render();
    expect(buttons(tree).map(label)).toEqual(['All', 'Family', 'Friends', '★ Favorites']);
  });

  it('marks only the chosen chip as selected', async () => {
    expect(buttons(await render()).map((b) => b.props.accessibilityState.selected)).toEqual([true, false, false, false]);
    const tree = await render({ value: 'favorites' });
    expect(buttons(tree).map((b) => b.props.accessibilityState.selected)).toEqual([false, false, false, true]);
  });

  it('calls onChange with the tapped chip', async () => {
    const onChange = jest.fn();
    const tree = await render({ onChange });
    for (const b of buttons(tree).slice(1)) await act(async () => b.props.onPress());
    expect(onChange.mock.calls).toEqual([['family'], ['friends'], ['favorites']]);
  });
});
