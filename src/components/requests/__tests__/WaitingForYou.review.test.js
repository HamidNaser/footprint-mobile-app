/**
 * 039 final review items 3 and 4: Waiting for you shows its count in the heading (US9: "Waiting for you (4)"), and a
 * summary that cannot be read says so with Try again instead of the section vanishing (fails closed, US9.2).
 */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('../../Avatar', () => () => null);
jest.mock('../../../services/RequestsService', () => ({
  getSummary: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(), dismissNote: jest.fn(), getSent: jest.fn(), block: jest.fn(),
}));
// 053 T010: the Hub's own memory-request questions -- not this test's concern, kept empty and settled.
jest.mock('../../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
}));

import WaitingForYou from '../WaitingForYou';
import { getSummary } from '../../../services/RequestsService';
import { WAITING_LOAD_FAILED_TEXT, RETRY_BUTTON, waitingForYouHeading } from '../requestsWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'Parent', preFilledWord: 'Child' };
const RAMI = { id: 'r3', type: 'request', kind: 'friend', from: { userId: 'u2', name: 'Rami Saleh' } };

let tree;
const mount = async () => {
  await act(async () => { tree = renderer.create(<WaitingForYou accessToken="tok" />); });
  await flush();
  return tree.root;
};
beforeEach(() => jest.clearAllMocks());
afterEach(() => { act(() => tree.unmount()); });

it('the heading carries the count: "Waiting for you (4)"', async () => {
  getSummary.mockResolvedValue({ waitingCount: 4, newest: [LINA, RAMI], confirmedNotes: [] });
  const root = await mount();
  expect(waitingForYouHeading(4)).toBe('Waiting for you (4)');
  expect(texts(root)).toContain('Waiting for you (4)');
});

it('a summary that cannot be read says so, with Try again (never vanishes, never a made-up list)', async () => {
  getSummary.mockRejectedValueOnce(Object.assign(new Error('503'), { status: 503 }));
  const root = await mount();
  expect(root.findAllByProps({ testID: 'waiting-for-you-failed' }).length).toBeGreaterThan(0);
  expect(texts(root)).toContain(WAITING_LOAD_FAILED_TEXT);
  expect(root.findAllByProps({ testID: 'request-card-r1' })).toHaveLength(0);

  getSummary.mockResolvedValueOnce({ waitingCount: 1, newest: [LINA], confirmedNotes: [] });
  const retry = root.findByProps({ testID: 'waiting-for-you-retry' });
  expect(texts(root)).toContain(RETRY_BUTTON);
  await act(async () => { retry.props.onPress(); });
  await flush();
  expect(getSummary).toHaveBeenCalledTimes(2);
  expect(texts(root)).not.toContain(WAITING_LOAD_FAILED_TEXT);
  expect(root.findAllByProps({ testID: 'request-card-r1' }).length).toBeGreaterThan(0);
});

it('a later read that fails keeps nothing stale on screen', async () => {
  getSummary.mockResolvedValueOnce({ waitingCount: 1, newest: [LINA], confirmedNotes: [] });
  const root = await mount();
  expect(root.findAllByProps({ testID: 'request-card-r1' }).length).toBeGreaterThan(0);
  getSummary.mockRejectedValueOnce(new Error('503'));
  await act(async () => { root.findByProps({ testID: 'request-decline-r1' }).props.onPress(); });
  await flush();
  // respondFamily resolved undefined; the re-read failed: the section says it could not be read.
  expect(texts(root)).toContain(WAITING_LOAD_FAILED_TEXT);
});
