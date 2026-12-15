/**
 * 053 T010, US2, R9 -- WaitingForYou's Hub side: the Users summary and the Hub's own pending
 * memory-request questions join one heading and one combined count; each source fails on its
 * own, so a Hub outage never blanks the Family/Friends half, and the reverse. Not now sends
 * PUT {"status":"declined"}, and a failed one shows a visible, per-card error.
 */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('../../Avatar', () => () => null);
jest.mock('../../../services/RequestsService', () => ({
  getSummary: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(), dismissNote: jest.fn(), getSent: jest.fn(), block: jest.fn(),
}));
jest.mock('../../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn(),
  updateMemoryQuestion: jest.fn(),
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import WaitingForYou from '../WaitingForYou';
import { getSummary } from '../../../services/RequestsService';
import { getReceivedMemoryQuestions, updateMemoryQuestion } from '../../../services/MemoryQuestionsService';
import { MEMORY_NOT_NOW_FAILED_TEXT } from '../requestsWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'Parent', preFilledWord: 'Child' };
const Q1 = { id: 'q1', status: 'pending', placeName: 'Amman', message: 'Tell me more', requestedBy: { id: 'u9', name: 'Karim' } };
const Q2 = { id: 'q2', status: 'pending', placeName: 'Beirut', message: 'And more', requestedBy: { id: 'u8', name: 'Rami' } };

let tree;
const mount = async () => {
  await act(async () => { tree = renderer.create(<WaitingForYou accessToken="tok" />); });
  await flush();
  return tree.root;
};
beforeEach(() => {
  jest.clearAllMocks();
  getReceivedMemoryQuestions.mockResolvedValue([]);
});
afterEach(() => { act(() => tree.unmount()); });

it('a combined heading and count with both sources healthy', async () => {
  getSummary.mockResolvedValue({ waitingCount: 1, newest: [LINA], confirmedNotes: [] });
  getReceivedMemoryQuestions.mockResolvedValue([Q1, Q2]);
  const root = await mount();
  expect(texts(root)).toContain('Waiting for you (3)'); // 1 Users + 2 Hub
  expect(root.findAllByProps({ testID: 'request-card-r1' }).length).toBeGreaterThan(0);
  expect(root.findAllByProps({ testID: 'memory-question-card-q1' }).length).toBeGreaterThan(0);
  expect(root.findAllByProps({ testID: 'memory-question-card-q2' }).length).toBeGreaterThan(0);
});

it('"<name> asks about <place>" has no trailing period on the card', async () => {
  getSummary.mockResolvedValue({ waitingCount: 0, newest: [], confirmedNotes: [] });
  getReceivedMemoryQuestions.mockResolvedValue([Q1]);
  const root = await mount();
  const line = texts(root).find((t) => t.includes('asks about'));
  expect(line).toBe('Karim asks about Amman');
});

describe('each source fails independently', () => {
  it('a Hub failure never blanks the Users half', async () => {
    getSummary.mockResolvedValue({ waitingCount: 1, newest: [LINA], confirmedNotes: [] });
    getReceivedMemoryQuestions.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
    const root = await mount();
    expect(root.findAllByProps({ testID: 'request-card-r1' }).length).toBeGreaterThan(0);
    expect(texts(root)).toContain('Waiting for you (1)'); // the Hub's failed share contributes 0
    expect(root.findAllByProps({ testID: 'waiting-for-you-hub-failed' }).length).toBeGreaterThan(0);
    expect(root.findAllByProps({ testID: 'waiting-for-you' }).length).toBeGreaterThan(0);
  });

  it('a Users failure never blanks the Hub half', async () => {
    getSummary.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
    getReceivedMemoryQuestions.mockResolvedValue([Q1]);
    const root = await mount();
    expect(root.findAllByProps({ testID: 'memory-question-card-q1' }).length).toBeGreaterThan(0);
    expect(texts(root)).toContain('Waiting for you (1)'); // the Users' failed share contributes 0
    expect(root.findAllByProps({ testID: 'waiting-for-you-failed' }).length).toBeGreaterThan(0);
    expect(root.findAllByProps({ testID: 'waiting-for-you' }).length).toBeGreaterThan(0);
  });

  it('both failing, with nothing else, is the old fully-failed shape (no "waiting-for-you")', async () => {
    getSummary.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
    getReceivedMemoryQuestions.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
    const root = await mount();
    expect(root.findAllByProps({ testID: 'waiting-for-you' })).toHaveLength(0);
    expect(root.findAllByProps({ testID: 'waiting-for-you-failed' }).length).toBeGreaterThan(0);
  });

  it("the Hub's own Try again reads it again, independent of the Users retry", async () => {
    getSummary.mockResolvedValue({ waitingCount: 0, newest: [], confirmedNotes: [] });
    getReceivedMemoryQuestions.mockRejectedValueOnce(Object.assign(new Error('503'), { status: 503 }));
    const root = await mount();
    const retry = root.findByProps({ testID: 'waiting-for-you-hub-retry' });
    getReceivedMemoryQuestions.mockResolvedValueOnce([Q1]);
    await act(async () => { retry.props.onPress(); });
    await flush();
    expect(getReceivedMemoryQuestions).toHaveBeenCalledTimes(2);
    expect(root.findAllByProps({ testID: 'memory-question-card-q1' }).length).toBeGreaterThan(0);
  });
});

describe('Not now', () => {
  it('sends PUT {"status":"declined"} and the card leaves at once', async () => {
    getSummary.mockResolvedValue({ waitingCount: 0, newest: [], confirmedNotes: [] });
    getReceivedMemoryQuestions.mockResolvedValue([Q1]);
    updateMemoryQuestion.mockResolvedValue({ status: 'declined' });
    const root = await mount();
    await act(async () => { root.findByProps({ testID: 'memory-question-notnow-q1' }).props.onPress(); });
    await flush();
    expect(updateMemoryQuestion).toHaveBeenCalledWith('q1', { status: 'declined' }, 'tok');
    expect(root.findAllByProps({ testID: 'memory-question-card-q1' })).toHaveLength(0);
  });

  it('a FAILED Not now shows a visible per-card error, and reverts', async () => {
    getSummary.mockResolvedValue({ waitingCount: 0, newest: [], confirmedNotes: [] });
    getReceivedMemoryQuestions.mockResolvedValue([Q1]);
    updateMemoryQuestion.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    const root = await mount();
    await act(async () => { root.findByProps({ testID: 'memory-question-notnow-q1' }).props.onPress(); });
    await flush();
    expect(root.findAllByProps({ testID: 'memory-question-card-q1' }).length).toBeGreaterThan(0);
    expect(texts(root)).toContain(MEMORY_NOT_NOW_FAILED_TEXT);
    expect(root.findAllByProps({ testID: 'memory-question-failed-q1' }).length).toBeGreaterThan(0);
  });

  it('a succeeded Not now shows no error', async () => {
    getSummary.mockResolvedValue({ waitingCount: 0, newest: [], confirmedNotes: [] });
    getReceivedMemoryQuestions.mockResolvedValue([Q1]);
    updateMemoryQuestion.mockResolvedValue({ status: 'declined' });
    const root = await mount();
    await act(async () => { root.findByProps({ testID: 'memory-question-notnow-q1' }).props.onPress(); });
    await flush();
    expect(texts(root)).not.toContain(MEMORY_NOT_NOW_FAILED_TEXT);
  });
});
