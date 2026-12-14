import React from 'react';
import { Image, StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../hooks/useMediaDerivative', () => ({ useMediaDerivative: jest.fn() }));
import { useMediaDerivative } from '../../../hooks/useMediaDerivative';
import FaceTile from '../FaceTile';

const BOX = { x: 0.25, y: 0.5, w: 0.1, h: 0.2 };

function render(props = {}) {
  let tree;
  act(() => {
    tree = renderer.create(<FaceTile mediaId="m1" box={BOX} size={80} accessibilityLabel="Ana" {...props} />);
  });
  return tree;
}
const hook = (o) => useMediaDerivative.mockReturnValue({ src: null, state: 'pending', onError: jest.fn(), ...o });

beforeEach(() => useMediaDerivative.mockReset());

it('asks the hook for the display copy of the media id', () => {
  hook({});
  render();
  expect(useMediaDerivative).toHaveBeenCalledWith({ mediaId: 'm1' }, { variant: 'display' });
});

it('shows a plain labelled placeholder with no image until the address is known', () => {
  hook({ state: 'pending' });
  const tree = render();
  expect(tree.root.findAllByType(Image)).toHaveLength(0);
  const sq = tree.root.findByProps({ testID: 'face-tile' });
  expect(sq.props.accessibilityLabel).toBe('Ana');
  expect(StyleSheet.flatten(sq.props.style)).toMatchObject({ width: 80, height: 80, overflow: 'hidden' });
});

it('keeps the image invisible until its own size is known, then crops it', () => {
  hook({ state: 'ready', src: 'https://x/a.jpg?v=1' });
  const tree = render();
  const img = tree.root.findByType(Image);
  expect(img.props.source).toEqual({ uri: 'https://x/a.jpg?v=1' });
  expect(StyleSheet.flatten(img.props.style).opacity).toBe(0);
  act(() => img.props.onLoad({ nativeEvent: { source: { width: 1600, height: 1000 } } }));
  const s = StyleSheet.flatten(tree.root.findByType(Image).props.style);
  expect(s.position).toBe('absolute');
  expect(parseFloat(s.width)).toBeCloseTo(571.43, 2);
  expect(parseFloat(s.top)).toBeCloseTo(-164.29, 2);
  expect(s.opacity).toBeUndefined();
});

it('ignores a size that was read for another address', () => {
  hook({ state: 'ready', src: 'https://x/a.jpg' });
  const tree = render();
  act(() => tree.root.findByType(Image).props.onLoad({ nativeEvent: { source: { width: 1600, height: 1000 } } }));
  hook({ state: 'ready', src: 'https://x/b.jpg' });
  act(() => tree.update(<FaceTile mediaId="m1" box={BOX} size={80} accessibilityLabel="Ana" />));
  expect(StyleSheet.flatten(tree.root.findByType(Image).props.style).opacity).toBe(0);
});

it('passes load errors to the hook', () => {
  const onError = jest.fn();
  hook({ state: 'ready', src: 'https://x/a.jpg', onError });
  const tree = render();
  tree.root.findByType(Image).props.onError();
  expect(onError).toHaveBeenCalled();
});

it('shows the placeholder when there is no box', () => {
  hook({ state: 'ready', src: 'https://x/a.jpg' });
  const tree = render({ box: null });
  expect(tree.root.findAllByType(Image)).toHaveLength(0);
});
