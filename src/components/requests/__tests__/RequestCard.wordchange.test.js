/** 039 T056 -- the word_change variant of the request card. */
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

const ITEM = { id: 'w1', type: 'word_change', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'father', proposedWord: 'step-parent' };

let tree;
const mount = (props = {}) => {
  act(() => { tree = renderer.create(<RequestCard item={ITEM} {...props} />); });
  return tree.root;
};
afterEach(() => { act(() => tree.unmount()); });

it('says what the sender now says and what it was, with Confirm and Decline and no word list', () => {
  const root = mount();
  expect(texts(root)).toContain('Lina now says: \u201CYou\'re my step-parent.\u201D (was: father)');
  expect(texts(root)).toContain('Confirm');
  expect(texts(root)).toContain('Decline');
  expect(root.findAllByProps({ testID: 'request-word-w1' })).toHaveLength(0);
  expect(byId(root, 'request-confirm-w1').props.disabled).toBe(false);
});

it('Confirm sends an empty body; Decline calls onDecline', () => {
  const onConfirm = jest.fn(); const onDecline = jest.fn();
  const root = mount({ onConfirm, onDecline });
  act(() => byId(root, 'request-confirm-w1').props.onPress());
  expect(onConfirm).toHaveBeenCalledWith({});
  act(() => byId(root, 'request-decline-w1').props.onPress());
  expect(onDecline).toHaveBeenCalled();
});

it('after word_required it shows my own word list, Confirm unavailable until a fitting word is chosen, then sends it', () => {
  const onConfirm = jest.fn();
  const root = mount({ onConfirm, wordRequired: true });
  expect(texts(root)).toContain('Lina is your:');
  expect(byId(root, 'request-confirm-w1').props.disabled).toBe(true);
  act(() => byId(root, 'request-word-w1').props.onPress());
  act(() => byId(root, 'request-option-w1-Sibling').props.onPress()); // does not fit step-parent
  expect(byId(root, 'request-confirm-w1').props.disabled).toBe(true);
  act(() => byId(root, 'request-word-w1').props.onPress());
  act(() => byId(root, 'request-option-w1-Child').props.onPress());
  expect(byId(root, 'request-confirm-w1').props.disabled).toBe(false);
  act(() => byId(root, 'request-confirm-w1').props.onPress());
  expect(onConfirm).toHaveBeenCalledWith({ relationship: 'Child' });
});

it('says nothing gendered', () => {
  expect(texts(mount({ wordRequired: true })).join(' ')).not.toMatch(/\b(he|she|her|his|him)\b/i);
});
