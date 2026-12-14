/** 039 T044 -- counter-questions on the Requests screen (list, count, actions, "will be asked to agree"). */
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
  changeMyWord: jest.fn(), letGo: jest.fn(),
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
import { getWaiting, respondFamily, getSent, getDeclined, changeMyWord, letGo } from '../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const COUNTER = { id: 'c1', type: 'counter_question', kind: 'family', from: { userId: 'u1', name: 'Karim Haddad' }, theirWord: 'Child', yourWord: 'Sibling' };
const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u2', name: 'Lina Haddad' }, theirWord: 'Parent', preFilledWord: 'Child' };

let tree;
const mount = async () => {
  act(() => { tree = renderer.create(<RequestsScreen navigation={{ goBack: jest.fn() }} />); });
  await flush();
  return tree.root;
};
beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok' });
  getWaiting.mockResolvedValue([COUNTER, LINA]);
  getSent.mockResolvedValue([]);
  getDeclined.mockResolvedValue([]);
  changeMyWord.mockResolvedValue({ status: 'connected' });
  letGo.mockResolvedValue(null);
});
afterEach(() => { act(() => tree.unmount()); });

it('lists the counter-question and counts it', async () => {
  const root = await mount();
  expect(texts(root)).toContain('For you (2)');
  expect(byId(root, 'request-confirm-c1')).toBeTruthy();
});

it('Change my word calls changeMyWord with the fitting word and the card leaves', async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-confirm-c1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(changeMyWord).toHaveBeenCalledWith('c1', { relationship: 'Parent' }, 'tok');
  expect(root.findAllByProps({ testID: 'request-card-c1' })).toHaveLength(0);
});

it('Withdraw request calls letGo and the card leaves', async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-withdraw-c1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(letGo).toHaveBeenCalledWith('c1', 'tok');
  expect(root.findAllByProps({ testID: 'request-card-c1' })).toHaveLength(0);
});

it('a confirm answered awaiting_sender says the sender will be asked to agree', async () => {
  respondFamily.mockResolvedValue({ status: 'awaiting_sender' });
  const root = await mount();
  await act(async () => { byId(root, 'request-confirm-r1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(root.findAllByProps({ testID: 'request-card-r1' })).toHaveLength(0);
  expect(texts(root)).toContain('Lina will be asked to agree');
});
