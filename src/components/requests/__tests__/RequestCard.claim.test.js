/** 039 T065 -- the claim card: "is this who you meant?" (FR-007a). */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../Avatar', () => () => null);
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});

import RequestCard from '../RequestCard';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });

const WITH_WORD = { id: 'k1', type: 'claim', kind: 'family', from: { userId: 'u9', name: 'Dana M.' }, theirWord: 'parent' };
const NO_WORD = { id: 'k2', type: 'claim', kind: 'family', from: { userId: 'u9', name: 'Dana M.' }, wordUnset: true };
const FRIEND = { id: 'k3', type: 'claim', kind: 'friend', from: { userId: 'u9', name: 'Dana M.' } };

let tree;
const mount = (item, props = {}) => {
  act(() => { tree = renderer.create(<RequestCard item={item} {...props} />); });
  return tree.root;
};
afterEach(() => { act(() => tree.unmount()); });

it('asks whether this is who they meant, with Yes, that\'s them and Not them', () => {
  const root = mount(WITH_WORD, { onConfirm: jest.fn(), onDecline: jest.fn() });
  expect(texts(root)).toContain('Dana M. opened your invitation. Is this who you meant?');
  expect(texts(root)).toContain("Yes, that's them");
  expect(texts(root)).toContain('Not them');
  expect(texts(root)).not.toContain('Confirm');
  expect(texts(root)).not.toContain('Decline');
});

it('with a word or a friend link there is no word list, and Yes sends an empty body', () => {
  for (const item of [WITH_WORD, FRIEND]) {
    const onConfirm = jest.fn();
    const root = mount(item, { onConfirm, onDecline: jest.fn() });
    expect(root.findAllByProps({ testID: `request-word-${item.id}` })).toHaveLength(0);
    act(() => byId(root, `request-confirm-${item.id}`).props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({});
    act(() => tree.unmount());
  }
  tree = renderer.create(<Text />);
});

it('a family link with no word shows the list and Yes waits until a word is chosen', () => {
  const onConfirm = jest.fn();
  const root = mount(NO_WORD, { onConfirm, onDecline: jest.fn() });
  expect(texts(root).join(' | ')).toContain('Dana is your:');
  expect(byId(root, 'request-confirm-k2').props.disabled).toBe(true);
  act(() => byId(root, 'request-confirm-k2').props.onPress());
  expect(onConfirm).not.toHaveBeenCalled();
  act(() => byId(root, 'request-word-k2').props.onPress());
  act(() => byId(root, 'request-option-k2-Parent').props.onPress());
  expect(byId(root, 'request-confirm-k2').props.disabled).toBe(false);
  act(() => byId(root, 'request-confirm-k2').props.onPress());
  expect(onConfirm).toHaveBeenCalledWith({ relationship: 'Parent' });
});

it('an own word is sent as Other with the label', () => {
  const onConfirm = jest.fn();
  const root = mount(NO_WORD, { onConfirm, onDecline: jest.fn() });
  act(() => byId(root, 'request-word-k2').props.onPress());
  act(() => byId(root, 'request-option-k2-else').props.onPress());
  act(() => byId(root, 'request-own-k2').props.onChangeText('godmother'));
  act(() => byId(root, 'request-confirm-k2').props.onPress());
  expect(onConfirm).toHaveBeenCalledWith({ relationship: 'Other', customLabel: 'godmother' });
});

it('Not them calls onDecline', () => {
  const onDecline = jest.fn();
  const root = mount(WITH_WORD, { onConfirm: jest.fn(), onDecline });
  act(() => byId(root, 'request-decline-k1').props.onPress());
  expect(onDecline).toHaveBeenCalled();
});
