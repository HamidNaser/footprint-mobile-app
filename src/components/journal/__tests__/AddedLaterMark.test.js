import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import AddedLaterMark from '../AddedLaterMark';

it('shows a dot and the words "Added later"', () => {
  let tree;
  act(() => { tree = create(<AddedLaterMark />); });
  expect(tree.root.findByProps({ testID: 'added-later-mark' })).toBeTruthy();
  expect(tree.root.findByProps({ testID: 'added-later-dot' })).toBeTruthy();
  expect(tree.root.findByType(Text).props.children).toBe('Added later');
});

it('takes its colour from the screen it sits on', () => {
  let tree;
  act(() => { tree = create(<AddedLaterMark color="#8AA0BC" />); });
  expect(tree.root.findByType(Text).props.style).toEqual(expect.arrayContaining([expect.objectContaining({ color: '#8AA0BC' })]));
});
