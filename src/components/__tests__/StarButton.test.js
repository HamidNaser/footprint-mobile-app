/** 028 T021 -- StarButton: a star with its own touch target. */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import StarButton from '../StarButton';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = (props = {}, parentPress) => {
  let tree;
  act(() => {
    tree = renderer.create(
      <TouchableOpacity onPress={parentPress} testID="row">
        <StarButton starred={false} onPress={() => {}} {...props} />
      </TouchableOpacity>,
    );
  });
  return tree;
};
const star = (tree) => tree.root.findByProps({ testID: 'star-button' });
const glyph = (tree) => tree.root.findByType(Text).props.children;

describe('StarButton', () => {
  it('shows ☆ when not starred and ★ when starred', () => {
    expect(glyph(render({ starred: false }))).toBe('☆');
    expect(glyph(render({ starred: true }))).toBe('★');
  });

  it('calls onPress when pressed', () => {
    const onPress = jest.fn();
    const tree = render({ onPress });
    act(() => { star(tree).props.onPress({ stopPropagation: jest.fn() }); });
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is its own touch target: a press is not handed to the row', () => {
    const rowPress = jest.fn();
    const tree = render({}, rowPress);
    // A touchable of its own, nested inside the row's touchable, that handles the press itself.
    const touchables = tree.root.findAllByType(TouchableOpacity);
    expect(touchables).toHaveLength(2);
    expect(star(tree).props.onPress).toEqual(expect.any(Function));
    act(() => { star(tree).props.onPress({ stopPropagation: jest.fn() }); });
    expect(rowPress).not.toHaveBeenCalled();
  });

  it('has an accessibility label and state, naming the person when given', () => {
    const tree = render({ starred: true, name: 'Omar' });
    expect(star(tree).props.accessibilityRole).toBe('button');
    expect(star(tree).props.accessibilityLabel).toBe('Remove Omar from Favorites');
    expect(star(tree).props.accessibilityState).toEqual({ selected: true });
    const plain = render({ starred: false });
    expect(star(plain).props.accessibilityLabel).toBe('Add to Favorites');
    expect(star(plain).props.accessibilityState).toEqual({ selected: false });
  });
});
