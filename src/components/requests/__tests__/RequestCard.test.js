/** 039 T023 -- the phone request card: pre-filled word, own word, the no-word card, friend. */
import React from 'react';
import { Text, TouchableOpacity, TextInput } from 'react-native';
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

const FAMILY = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'parent', preFilledWord: 'child' };
const UNSET = { id: 'r2', type: 'request', kind: 'family', wordUnset: true, from: { userId: 'u1', name: 'Lina Haddad' } };
const FRIEND = { id: 'r3', type: 'request', kind: 'friend', from: { userId: 'u2', name: 'Rami Saleh' } };

let tree;
const mount = (item, props = {}) => {
  act(() => { tree = renderer.create(<RequestCard item={item} {...props} />); });
  return tree.root;
};
afterEach(() => { act(() => tree.unmount()); });

describe('family card', () => {
  it('reads name, what they said, and the pre-filled word', () => {
    const root = mount(FAMILY);
    const t = texts(root);
    expect(t).toContain('Lina Haddad');
    expect(t).toContain('Lina says: \u201CYou\u2019re my parent.\u201D'.replace('\u2019', "'"));
    expect(t).toContain('Lina is your:');
    expect(t).toContain('child \u25BE');
    expect(t).toContain('Confirm');
    expect(t).toContain('Decline');
  });

  it('Confirm sends the pre-filled word; Decline sends nothing but the decline', () => {
    const onConfirm = jest.fn(); const onDecline = jest.fn();
    const root = mount(FAMILY, { onConfirm, onDecline });
    act(() => byId(root, 'request-confirm-r1').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'Child' });
    act(() => byId(root, 'request-decline-r1').props.onPress());
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it('the word can be changed to any family word', () => {
    const onConfirm = jest.fn();
    const root = mount(FAMILY, { onConfirm });
    act(() => byId(root, 'request-word-r1').props.onPress());
    act(() => byId(root, 'request-option-r1-Sibling').props.onPress());
    expect(texts(root)).toContain('sibling \u25BE');
    act(() => byId(root, 'request-confirm-r1').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'Sibling' });
  });

  it('Something else takes an own label', () => {
    const onConfirm = jest.fn();
    const root = mount(FAMILY, { onConfirm });
    act(() => byId(root, 'request-word-r1').props.onPress());
    act(() => byId(root, 'request-option-r1-else').props.onPress());
    expect(byId(root, 'request-confirm-r1').props.disabled).toBe(true);
    act(() => root.findByType(TextInput).props.onChangeText('Godmother'));
    act(() => byId(root, 'request-confirm-r1').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'Other', customLabel: 'Godmother' });
  });

  it('a pre-filled word that is not in the list opens as an own word', () => {
    const onConfirm = jest.fn();
    const root = mount({ ...FAMILY, preFilledWord: 'granddaughter' }, { onConfirm });
    act(() => byId(root, 'request-confirm-r1').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'Other', customLabel: 'granddaughter' });
  });
});

describe('the no-word card (FR-012a)', () => {
  it('says the sender has not said, shows no word, and Confirm waits for a choice', () => {
    const onConfirm = jest.fn();
    const root = mount(UNSET, { onConfirm });
    const t = texts(root);
    expect(t).toContain("Lina Haddad added you as family. Lina hasn't said how you're related.");
    expect(t).toContain('Choose\u2026 \u25BE');
    expect(byId(root, 'request-confirm-r2').props.disabled).toBe(true);
    act(() => byId(root, 'request-confirm-r2').props.onPress());
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => byId(root, 'request-word-r2').props.onPress());
    act(() => byId(root, 'request-option-r2-Parent').props.onPress());
    expect(byId(root, 'request-confirm-r2').props.disabled).toBe(false);
    act(() => byId(root, 'request-confirm-r2').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'Parent' });
  });

  it('ignores a pre-filled word when the sender chose none', () => {
    const root = mount({ ...UNSET, preFilledWord: 'child' });
    expect(texts(root)).toContain('Choose\u2026 \u25BE');
  });
});

describe('friend card', () => {
  it('reads "Rami wants to be friends." with no word picker', () => {
    const onConfirm = jest.fn();
    const root = mount(FRIEND, { onConfirm });
    expect(texts(root)).toContain('Rami wants to be friends.');
    expect(root.findAllByProps({ testID: 'request-word-r3' })).toHaveLength(0);
    act(() => byId(root, 'request-confirm-r3').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ accept: true });
  });
});

describe('state', () => {
  it('says so when the answer was not taken, and locks the buttons while busy', () => {
    const root = mount(FAMILY, { failed: true, busy: true });
    expect(texts(root)).toContain("Couldn't send your answer \u2014 try again");
    expect(byId(root, 'request-confirm-r1').props.disabled).toBe(true);
    expect(root.findAllByType(TouchableOpacity).length).toBeGreaterThan(2);
  });
});

describe('Block in the ⋯ menu (T034, FR-022)', () => {
  it('no ⋯ without an onBlock; with one the card has a ⋯ and no Block button of its own', () => {
    const plain = mount(FRIEND);
    expect(plain.findAllByProps({ testID: 'request-more-r3' })).toHaveLength(0);
    act(() => tree.unmount());
    const root = mount(FRIEND, { onBlock: jest.fn(), checkInvitation: jest.fn().mockResolvedValue(false) });
    expect(byId(root, 'request-more-r3').props.accessibilityLabel).toBe('More options for Rami Saleh');
    expect(texts(root)).not.toContain('Block');
  });
  it('⋯ opens the sheet, Block then Block again calls onBlock', async () => {
    const onBlock = jest.fn();
    const root = mount(FRIEND, { onBlock, checkInvitation: jest.fn().mockResolvedValue(false) });
    act(() => byId(root, 'request-more-r3').props.onPress());
    expect(texts(root)).toContain('Block');
    act(() => byId(root, 'block-sheet-block').props.onPress());
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    act(() => byId(root, 'block-sheet-confirm').props.onPress());
    expect(onBlock).toHaveBeenCalledTimes(1);
  });
});
