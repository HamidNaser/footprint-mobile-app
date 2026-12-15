/** 039 T041 -- the Requests n > banner at the top of Family opens the Requests route. */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import RequestsBanner from '../RequestsBanner';

global.IS_REACT_ACT_ENVIRONMENT = true;
const render = async (props) => {
  let tree;
  await act(async () => { tree = renderer.create(<RequestsBanner {...props} />); });
  return tree;
};
const text = (tree) => tree.root.findAllByType(Text).map((t) => t.props.children).join('');

describe('RequestsBanner', () => {
  it('shows Requests with the number and a chevron', async () => {
    expect(text(await render({ count: 2, onPress: () => {} }))).toBe('Requests 2 \u203A');
  });
  it('shows Requests without a number when none waits', async () => {
    expect(text(await render({ count: null, onPress: () => {} }))).toBe('Requests \u203A');
    expect(text(await render({ count: 0, onPress: () => {} }))).toBe('Requests \u203A');
  });
  it('opens on tap', async () => {
    const onPress = jest.fn();
    const tree = await render({ count: 1, onPress });
    await act(async () => tree.root.findByType(TouchableOpacity).props.onPress());
    expect(onPress).toHaveBeenCalled();
  });
});
