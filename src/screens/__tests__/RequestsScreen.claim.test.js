/** 039 T065 -- claim cards on the Requests screen: listed, counted, answered. */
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
  changeMyWord: jest.fn(), letGo: jest.fn(), confirmClaim: jest.fn(), rejectClaim: jest.fn(),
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
import { getWaiting, getSent, getDeclined, confirmClaim, rejectClaim } from '../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const CLAIM = { id: 'k1', type: 'claim', kind: 'friend', from: { userId: 'u9', name: 'Dana M.' } };

let tree;
const mount = async () => {
  act(() => { tree = renderer.create(<RequestsScreen navigation={{ goBack: jest.fn() }} />); });
  await flush();
  return tree.root;
};
beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok' });
  getWaiting.mockResolvedValue([CLAIM]);
  getSent.mockResolvedValue([]);
  getDeclined.mockResolvedValue([]);
  confirmClaim.mockResolvedValue({});
  rejectClaim.mockResolvedValue(null);
});
afterEach(() => { act(() => tree.unmount()); });

it('lists and counts a claim, with a Block menu', async () => {
  const root = await mount();
  expect(texts(root)).toContain('For you (1)');
  expect(texts(root)).toContain('Dana M. opened your invitation. Is this who you meant?');
  expect(byId(root, 'request-more-k1')).toBeTruthy();
});

it("Yes, that's them confirms and the card leaves", async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-confirm-k1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(confirmClaim).toHaveBeenCalledWith('k1', {}, 'tok');
  expect(root.findAllByProps({ testID: 'request-card-k1' })).toHaveLength(0);
});

it('Not them rejects and the card leaves', async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-decline-k1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(rejectClaim).toHaveBeenCalledWith('k1', 'tok');
  expect(root.findAllByProps({ testID: 'request-card-k1' })).toHaveLength(0);
});
