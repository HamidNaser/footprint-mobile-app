/** 039 T024 -- the phone Requests screen, segment For you (FR-027). */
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
  getWaiting: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(),
}));
jest.mock('../../components/Avatar', () => () => null);

import RequestsScreen from '../RequestsScreen';
import { useAuth } from '../../context/AuthContext';
import { getWaiting, respondFamily, respondFriend } from '../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); }); };

const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'parent', preFilledWord: 'child' };
const RAMI = { id: 'r3', type: 'request', kind: 'friend', from: { userId: 'u2', name: 'Rami Saleh' } };
const OTHER = { id: 'x1', type: 'counter', kind: 'family', from: { userId: 'u3', name: 'Karim' } };

let tree;
const mount = async (props = {}) => {
  act(() => { tree = renderer.create(<RequestsScreen navigation={{ goBack: jest.fn() }} {...props} />); });
  await flush();
  return tree.root;
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok' });
  getWaiting.mockResolvedValue([LINA, RAMI, OTHER]);
  respondFamily.mockResolvedValue({ status: 'connected' });
  respondFriend.mockResolvedValue({ status: 'connected' });
});
afterEach(() => { act(() => tree.unmount()); });

it('shows the three segments, For you first with its count', async () => {
  const root = await mount();
  const t = texts(root);
  expect(t).toContain('Requests');
  expect(t).toContain('For you (2)');
  expect(t).toContain('Sent');
  expect(t).toContain('Declined');
});

it('lists every waiting request with a card; other item types are not carded yet', async () => {
  const root = await mount();
  expect(getWaiting).toHaveBeenCalledWith('tok');
  expect(byId(root, 'request-confirm-r1')).toBeTruthy();
  expect(byId(root, 'request-confirm-r3')).toBeTruthy();
  expect(root.findAllByProps({ testID: 'request-confirm-x1' })).toHaveLength(0);
});

it('Confirm answers and the card leaves at once', async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-confirm-r1').props.onPress(); });
  expect(respondFamily).toHaveBeenCalledWith('r1', { accept: true, relationship: 'Child' }, 'tok');
  expect(root.findAllByProps({ testID: 'request-confirm-r1' })).toHaveLength(0);
  expect(texts(root)).toContain('For you (1)');
});

it('Decline on a friend request answers accept:false', async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-decline-r3').props.onPress(); });
  expect(respondFriend).toHaveBeenCalledWith('r3', { accept: false }, 'tok');
});

it('an answer the server did not take keeps the card', async () => {
  respondFriend.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
  const root = await mount();
  await act(async () => { byId(root, 'request-confirm-r3').props.onPress(); });
  expect(byId(root, 'request-confirm-r3')).toBeTruthy();
  expect(texts(root).some((s) => /try again/.test(s))).toBe(true);
});

it('says so when nothing waits', async () => {
  getWaiting.mockResolvedValue([]);
  const root = await mount();
  expect(texts(root)).toContain('Nothing is waiting for you.');
});

it('fails closed: an unreadable list says so, never shows an empty list', async () => {
  getWaiting.mockRejectedValue(new Error('503'));
  const root = await mount();
  const t = texts(root);
  expect(t).toContain("Couldn't load your requests \u2014 try again");
  expect(t).not.toContain('Nothing is waiting for you.');
});

it('Sent and Declined show empty placeholders until T028', async () => {
  const root = await mount();
  act(() => byId(root, 'requests-tab-declined').props.onPress());
  expect(texts(root)).toContain('A request sent to your email address leaves this list 37 days after it was sent.');
  act(() => byId(root, 'requests-tab-sent').props.onPress());
  expect(root.findAllByProps({ testID: 'request-confirm-r1' })).toHaveLength(0);
});

it('the back button goes back', async () => {
  const goBack = jest.fn();
  const root = await mount({ navigation: { goBack } });
  act(() => byId(root, 'requests-back').props.onPress());
  expect(goBack).toHaveBeenCalled();
});
