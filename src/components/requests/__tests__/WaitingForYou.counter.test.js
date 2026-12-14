/** 039 T044 -- counter-questions on Home -> Suggestions. */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../Avatar', () => () => null);
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('../../../services/RequestsService', () => ({
  getSummary: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(), dismissNote: jest.fn(),
  getSent: jest.fn(), block: jest.fn(), changeMyWord: jest.fn(), letGo: jest.fn(),
}));
// 053 T010: the Hub's own memory-request questions -- not this test's concern, kept empty and settled.
jest.mock('../../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
}));

import WaitingForYou from '../WaitingForYou';
import { getSummary, respondFamily, changeMyWord, letGo } from '../../../services/RequestsService';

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
  await act(async () => { tree = renderer.create(<WaitingForYou accessToken="tok" />); });
  await flush();
  return tree.root;
};
beforeEach(() => {
  jest.clearAllMocks();
  getSummary.mockResolvedValue({ waitingCount: 2, newest: [COUNTER, LINA], confirmedNotes: [] });
  changeMyWord.mockResolvedValue({ status: 'connected' });
  letGo.mockResolvedValue(null);
});
afterEach(() => { act(() => tree.unmount()); });

it('shows the counter-question card, and Change my word answers it', async () => {
  const root = await mount();
  expect(texts(root)).toContain('Change my word to parent');
  await act(async () => { byId(root, 'request-confirm-c1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(changeMyWord).toHaveBeenCalledWith('c1', { relationship: 'Parent' }, 'tok');
});

it('Withdraw request calls letGo', async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-withdraw-c1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(letGo).toHaveBeenCalledWith('c1', 'tok');
});

it('a confirm answered awaiting_sender says the sender will be asked to agree', async () => {
  respondFamily.mockResolvedValue({ status: 'awaiting_sender' });
  const root = await mount();
  await act(async () => { byId(root, 'request-confirm-r1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(texts(root)).toContain('Lina will be asked to agree');
});
