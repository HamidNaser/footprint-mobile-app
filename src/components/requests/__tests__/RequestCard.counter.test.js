/** 039 T044 -- the counter-question card, both variants. */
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

const WITH_WORD = { id: 'c1', type: 'counter_question', kind: 'family', from: { userId: 'u1', name: 'Karim Haddad' }, theirWord: 'Child', yourWord: 'Sibling' };
const NO_WORD = { id: 'c2', type: 'counter_question', kind: 'family', from: { userId: 'u1', name: 'Karim Haddad' }, theirWord: 'Child' };

let tree;
const mount = (item, props = {}) => {
  act(() => { tree = renderer.create(<RequestCard item={item} {...props} />); });
  return tree.root;
};
afterEach(() => { act(() => tree.unmount()); });

describe('counter-question with my word', () => {
  it('names both words and offers Change my word to <fitting> and Withdraw request', () => {
    const root = mount(WITH_WORD, { onConfirm: jest.fn(), onWithdraw: jest.fn() });
    const t = texts(root).join(' | ');
    expect(t).toContain('Karim Haddad — your words don\'t match. You said Karim is your sibling. Karim says: “You\'re my child.”');
    expect(texts(root)).toContain('Change my word to parent');
    expect(texts(root)).toContain('Withdraw request');
    expect(texts(root)).not.toContain('Decline');
  });
  it('Change my word sends the fitting word; Withdraw request calls onWithdraw', () => {
    const onConfirm = jest.fn(); const onWithdraw = jest.fn();
    const root = mount(WITH_WORD, { onConfirm, onWithdraw });
    act(() => byId(root, 'request-confirm-c1').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ relationship: 'Parent' });
    act(() => byId(root, 'request-withdraw-c1').props.onPress());
    expect(onWithdraw).toHaveBeenCalled();
  });
  it('says nothing gendered', () => {
    const root = mount(WITH_WORD);
    expect(texts(root).join(' ')).not.toMatch(/\b(he|she|her|his|him)\b/i);
  });
});

describe('counter-question with no word of mine', () => {
  it('shows what they said, an empty list, Confirm unavailable and Withdraw request', () => {
    const root = mount(NO_WORD, { onConfirm: jest.fn(), onWithdraw: jest.fn() });
    const t = texts(root);
    expect(t).toContain('Karim says: \u201CYou\u2019re my child.\u201D'.replace('\u2019', "'"));
    expect(t).toContain('Karim is your:');
    expect(t).toContain('Choose\u2026 \u25BE');
    expect(t).toContain('Confirm');
    expect(t).toContain('Withdraw request');
    expect(byId(root, 'request-confirm-c2').props.disabled).toBe(true);
  });
  it('a word that does not fit keeps Confirm unavailable; a fitting one enables it and sends it', () => {
    const onConfirm = jest.fn();
    const root = mount(NO_WORD, { onConfirm });
    act(() => byId(root, 'request-word-c2').props.onPress());
    act(() => byId(root, 'request-option-c2-Sibling').props.onPress());
    expect(byId(root, 'request-confirm-c2').props.disabled).toBe(true);
    act(() => byId(root, 'request-word-c2').props.onPress());
    act(() => byId(root, 'request-option-c2-StepParent').props.onPress());
    expect(byId(root, 'request-confirm-c2').props.disabled).toBe(false);
    act(() => byId(root, 'request-confirm-c2').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ relationship: 'StepParent' });
  });
  it('Something else with an own word fits anything', () => {
    const onConfirm = jest.fn();
    const root = mount(NO_WORD, { onConfirm });
    act(() => byId(root, 'request-word-c2').props.onPress());
    act(() => byId(root, 'request-option-c2-else').props.onPress());
    act(() => byId(root, 'request-own-c2').props.onChangeText('godmother'));
    act(() => byId(root, 'request-confirm-c2').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ relationship: 'Other', customLabel: 'godmother' });
  });
  it('Withdraw request calls onWithdraw', () => {
    const onWithdraw = jest.fn();
    const root = mount(NO_WORD, { onWithdraw });
    act(() => byId(root, 'request-withdraw-c2').props.onPress());
    expect(onWithdraw).toHaveBeenCalled();
  });
});
