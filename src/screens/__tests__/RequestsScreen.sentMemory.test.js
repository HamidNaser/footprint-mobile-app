/**
 * 053 T011 fix (independent review, Critical 2; US2 5, R9) -- the asker's own sent Hub
 * questions on the Requests screen's Sent tab: "Waiting for <name>" / "<name> answered"
 * (contracts/screens.md's "Sender's view" row), Open on an answered one, each independent of
 * the Users-side Sent list (R9).
 */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/RequestsService', () => ({
  getWaiting: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(),
  getSent: jest.fn(), getDeclined: jest.fn(), withdraw: jest.fn(), withdrawInvitation: jest.fn(),
  acceptLater: jest.fn(), remove: jest.fn(), block: jest.fn(), sendAgain: jest.fn(),
}));
jest.mock('../../components/Avatar', () => () => null);
jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
  getSentMemoryQuestions: jest.fn(),
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import RequestsScreen from '../RequestsScreen';
import { useAuth } from '../../context/AuthContext';
import { getWaiting, getSent, getDeclined } from '../../services/RequestsService';
import { getSentMemoryQuestions } from '../../services/MemoryQuestionsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const openTab = (root, key) => act(() => byId(root, `requests-tab-${key}`).props.onPress());

const WAITING = { id: 'r1', status: 'pending', requestedFrom: { id: 'u9', name: 'Karim' } };
const ANSWERED = {
  id: 'r2', status: 'fulfilled', requestedFrom: { id: 'u8', name: 'Rami' }, answerEntryId: 'e1',
};

let tree;
let navigation;
const mount = async (props = {}) => {
  navigation = { goBack: jest.fn(), navigate: jest.fn() };
  act(() => { tree = renderer.create(<RequestsScreen navigation={navigation} {...props} />); });
  await flush();
  return tree.root;
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok', user: { firstName: 'Lina', lastName: 'Haddad' } });
  getWaiting.mockResolvedValue([]);
  getSent.mockResolvedValue([]);
  getDeclined.mockResolvedValue([]);
  getSentMemoryQuestions.mockResolvedValue([]);
});
afterEach(() => { act(() => tree.unmount()); });

it('shows "Waiting for <name>" for a pending sent question, with no Open', async () => {
  getSentMemoryQuestions.mockResolvedValue([WAITING]);
  const root = await mount();
  openTab(root, 'sent');
  await flush();
  expect(texts(root)).toContain('Waiting for Karim');
  expect(root.findAllByProps({ testID: 'sent-memory-open-r1' })).toHaveLength(0);
  expect(getSentMemoryQuestions).toHaveBeenCalledWith('tok');
});

it('a declined (put off) sent question still reads "Waiting for <name>" -- never told it was put off', async () => {
  getSentMemoryQuestions.mockResolvedValue([{ ...WAITING, status: 'declined' }]);
  const root = await mount();
  openTab(root, 'sent');
  await flush();
  expect(texts(root)).toContain('Waiting for Karim');
});

it('shows "<name> answered" with Open for a fulfilled sent question', async () => {
  getSentMemoryQuestions.mockResolvedValue([ANSWERED]);
  const root = await mount();
  openTab(root, 'sent');
  await flush();
  expect(texts(root)).toContain('Rami answered');
  expect(texts(root)).toContain('Open');
});

it('Open navigates to the Journal to read the answered memory (contracts/journal-open.md)', async () => {
  getSentMemoryQuestions.mockResolvedValue([ANSWERED]);
  const root = await mount();
  openTab(root, 'sent');
  await flush();
  act(() => { byId(root, 'sent-memory-open-r2').props.onPress(); });
  expect(navigation.navigate).toHaveBeenCalledWith('Journal', {
    openMemory: expect.objectContaining({ entryId: 'e1', returnTo: 'Requests' }),
  });
});

it('folds the sent-memory count into "Sent (n)"', async () => {
  getSent.mockResolvedValue([]);
  getSentMemoryQuestions.mockResolvedValue([WAITING, ANSWERED]);
  const root = await mount();
  expect(texts(root)).toContain('Sent (2)');
});

it('a Hub failure on Sent never blanks the Users-side Sent list (R9)', async () => {
  getSent.mockResolvedValue([{ id: 's1', type: 'id', sentTo: 'FP-1', createdAt: '2026-12-01T00:00:00Z' }]);
  getSentMemoryQuestions.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
  const root = await mount();
  openTab(root, 'sent');
  await flush();
  expect(root.findAllByProps({ testID: 'sent-row-s1' }).length).toBeGreaterThan(0);
  expect(root.findAllByProps({ testID: 'requests-sent-memory-retry' }).length).toBeGreaterThan(0);
});
