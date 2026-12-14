/** 039 T056 -- word changes on the Requests screen: listed and counted, Confirm / Decline, and word_required. */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/RequestsService', () => ({
  getWaiting: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(), getSent: jest.fn(), getDeclined: jest.fn(),
  withdraw: jest.fn(), withdrawInvitation: jest.fn(), acceptLater: jest.fn(), remove: jest.fn(), block: jest.fn(),
  confirmProposal: jest.fn(), declineProposal: jest.fn(),
}));
jest.mock('../../components/Avatar', () => () => null);
// 053 T010: the Hub's own memory-request questions -- not this test's concern, kept empty and settled.
jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
  getSentMemoryQuestions: jest.fn().mockResolvedValue([]),
}));

import RequestsScreen from '../RequestsScreen';
import { useAuth } from '../../context/AuthContext';
import { getWaiting, getSent, getDeclined, confirmProposal, declineProposal } from '../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const WORD = { id: 'w1', type: 'word_change', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'Parent', proposedWord: 'StepParent' };

let tree;
const mount = async () => {
  act(() => { tree = renderer.create(<RequestsScreen navigation={{ goBack: jest.fn() }} />); });
  await flush();
  return tree.root;
};
beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok' });
  getWaiting.mockResolvedValue([WORD]);
  getSent.mockResolvedValue([]);
  getDeclined.mockResolvedValue([]);
  confirmProposal.mockResolvedValue({});
  declineProposal.mockResolvedValue(undefined);
});
afterEach(() => { act(() => tree.unmount()); });

it('lists the word change and counts it', async () => {
  const root = await mount();
  expect(texts(root)).toContain('For you (1)');
  expect(texts(root)).toContain('Lina now says: \u201CYou\'re my step-parent.\u201D (was: parent)');
});

it('Confirm confirms the proposal on the link and the card leaves; Decline declines it', async () => {
  let root = await mount();
  await act(async () => { byId(root, 'request-confirm-w1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(confirmProposal).toHaveBeenCalledWith('w1', {}, 'tok');
  expect(root.findAllByProps({ testID: 'request-card-w1' })).toHaveLength(0);
  act(() => tree.unmount());
  root = await mount();
  await act(async () => { byId(root, 'request-decline-w1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(declineProposal).toHaveBeenCalledWith('w1', 'tok');
});

it('word_required keeps the card and asks for my own word, then sends it', async () => {
  confirmProposal.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 400, code: 'word_required' }));
  const root = await mount();
  await act(async () => { byId(root, 'request-confirm-w1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(texts(root)).toContain('Lina is your:');
  expect(byId(root, 'request-confirm-w1').props.disabled).toBe(true);
  act(() => byId(root, 'request-word-w1').props.onPress());
  act(() => byId(root, 'request-option-w1-Child').props.onPress());
  await act(async () => { byId(root, 'request-confirm-w1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(confirmProposal).toHaveBeenLastCalledWith('w1', { relationship: 'Child' }, 'tok');
});
