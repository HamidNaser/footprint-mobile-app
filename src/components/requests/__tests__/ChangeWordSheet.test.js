/** 039 T056 -- ChangeWordSheet: Change my word for Karim, the word list, Ask Karim, and a waiting proposal with Withdraw. */
import React from 'react';
import { Text, Modal } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('../../Avatar', () => () => null);
jest.mock('../../../services/RequestsService', () => ({ proposeWord: jest.fn(), withdrawProposal: jest.fn() }));

import ChangeWordSheet from '../ChangeWordSheet';
import { proposeWord, withdrawProposal } from '../../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const TARGET = { linkId: 'l1', name: 'Karim Haddad', avatar: null };
let tree;
const mount = async (props = {}) => {
  const p = { target: TARGET, accessToken: 'tok', onClose: jest.fn(), onProposed: jest.fn(), ...props };
  await act(async () => { tree = renderer.create(<ChangeWordSheet {...p} />); });
  await flush();
  return { root: tree.root, p };
};
beforeEach(() => { jest.clearAllMocks(); proposeWord.mockResolvedValue({}); withdrawProposal.mockResolvedValue(undefined); });
afterEach(() => { act(() => tree.unmount()); });

it('renders nothing with no target', async () => {
  const { root } = await mount({ target: null });
  expect(root.findAllByType(Modal)).toHaveLength(0);
});

it('titles it for the person, lists the words, and Ask is unavailable until one is chosen', async () => {
  const { root } = await mount();
  expect(texts(root)).toContain('Change my word for Karim');
  expect(texts(root)).toContain('Parent');
  expect(texts(root)).toContain('Step-parent');
  expect(texts(root)).toContain('Ask Karim');
  expect(byId(root, 'change-word-ask').props.disabled).toBe(true);
});

it('choosing a word and Ask sends it as a proposal, then shows it waiting with Withdraw', async () => {
  const { root, p } = await mount();
  act(() => byId(root, 'change-word-option-StepParent').props.onPress());
  expect(byId(root, 'change-word-ask').props.disabled).toBe(false);
  await act(async () => { byId(root, 'change-word-ask').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(proposeWord).toHaveBeenCalledWith('l1', { relationship: 'StepParent' }, 'tok');
  expect(p.onProposed).toHaveBeenCalled();
  expect(texts(root).join(' | ')).toMatch(/step-parent/);
  expect(texts(root)).toContain('Withdraw');
});

it('Something else needs an own word, and sends it as Other with a label', async () => {
  const { root } = await mount();
  act(() => byId(root, 'change-word-option-else').props.onPress());
  expect(byId(root, 'change-word-ask').props.disabled).toBe(true);
  act(() => byId(root, 'change-word-own').props.onChangeText('godfather'));
  await act(async () => { byId(root, 'change-word-ask').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(proposeWord).toHaveBeenCalledWith('l1', { relationship: 'Other', customLabel: 'godfather' }, 'tok');
});

it('a proposal already waiting is shown with Withdraw, and Withdraw takes it back', async () => {
  const { root, p } = await mount({ pending: { word: 'step-father' } });
  expect(texts(root).join(' | ')).toMatch(/step-father/);
  expect(root.findAllByProps({ testID: 'change-word-ask' })).toHaveLength(0);
  await act(async () => { byId(root, 'change-word-withdraw').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(withdrawProposal).toHaveBeenCalledWith('l1', 'tok');
  expect(p.onClose).toHaveBeenCalled();
});

it('a failed ask says so and keeps the sheet', async () => {
  proposeWord.mockRejectedValue(new Error('x'));
  const { root, p } = await mount();
  act(() => byId(root, 'change-word-option-Parent').props.onPress());
  await act(async () => { byId(root, 'change-word-ask').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(root.findAllByProps({ testID: 'change-word-failed' }).length).toBeGreaterThan(0);
  expect(p.onProposed).not.toHaveBeenCalled();
});

it('Cancel, the backdrop and Back close it and change nothing', async () => {
  const { root, p } = await mount();
  act(() => byId(root, 'change-word-cancel').props.onPress());
  act(() => byId(root, 'change-word-backdrop').props.onPress());
  act(() => root.findByType(Modal).props.onRequestClose());
  expect(p.onClose).toHaveBeenCalledTimes(3);
  expect(proposeWord).not.toHaveBeenCalled();
});

it('says nothing gendered', async () => {
  const { root } = await mount({ pending: { word: 'step-father' } });
  expect(texts(root).join(' ')).not.toMatch(/\b(he|she|her|his|him)\b/i);
});
