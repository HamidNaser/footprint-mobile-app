/**
 * 053 T010, US2, R9 -- useMemoryQuestionsSummary: the Hub's own memory-request questions,
 * `received` split into `pending` and `notNow` (declined -- the viewer's own put-off list).
 * `sayNotNow` is optimistic: PUT {"status":"declined"}, reverting with `failedId` set on a
 * refusal -- the same shape `WaitingForYou`'s own `answer`/`blockSender` already use.
 */
jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn(),
  updateMemoryQuestion: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { getReceivedMemoryQuestions, updateMemoryQuestion } from '../../services/MemoryQuestionsService';
import { notifyWaitingChanged } from '../../services/waitingChanged';
import { useMemoryQuestionsSummary } from '../useMemoryQuestionsSummary';

global.IS_REACT_ACT_ENVIRONMENT = true;

const Probe = ({ onReady }) => {
  const hub = useMemoryQuestionsSummary('tok');
  onReady?.(hub);
  return <Text testID="status">{hub.status}</Text>;
};

let latest;
let trees = [];
const mount = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(<Probe onReady={(hub) => { latest = hub; }} />);
  });
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  trees.push(tree);
  return tree;
};

const PENDING = { id: 'q1', status: 'pending', placeName: 'Amman', requestedBy: { id: 'u1', name: 'Karim' } };
const DECLINED = { id: 'q2', status: 'declined', placeName: 'Beirut', requestedBy: { id: 'u2', name: 'Lina' } };
const FULFILLED = { id: 'q3', status: 'fulfilled', placeName: 'Swansea', requestedBy: { id: 'u3', name: 'Omar' } };

beforeEach(() => {
  getReceivedMemoryQuestions.mockReset();
  updateMemoryQuestion.mockReset();
});

// Each mounted Probe subscribes to `notifyWaitingChanged` (053 T011) for as long as it stays
// mounted -- unmounted here so one test's notify doesn't also re-trigger an earlier test's
// still-subscribed hook, which `toHaveBeenCalledTimes` assertions below depend on.
afterEach(() => {
  act(() => { trees.forEach((t) => t.unmount()); });
  trees = [];
});

it('splits received into pending and notNow (declined); fulfilled is left out of both', async () => {
  getReceivedMemoryQuestions.mockResolvedValue([PENDING, DECLINED, FULFILLED]);
  await mount();
  expect(getReceivedMemoryQuestions).toHaveBeenCalledWith('tok');
  expect(latest.status).toBe('ready');
  expect(latest.pending).toEqual([PENDING]);
  expect(latest.notNow).toEqual([DECLINED]);
  expect(latest.pendingCount).toBe(1);
});

it('fails closed: a read that cannot be done leaves both lists empty and status failed', async () => {
  getReceivedMemoryQuestions.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
  await mount();
  expect(latest.status).toBe('failed');
  expect(latest.pending).toEqual([]);
  expect(latest.notNow).toEqual([]);
  expect(latest.pendingCount).toBe(0);
});

describe('notifyWaitingChanged (053 T011)', () => {
  it('reads again when something that waits for the person changes elsewhere (e.g. PlaceMemoryScreen answering it)', async () => {
    getReceivedMemoryQuestions.mockResolvedValueOnce([PENDING]).mockResolvedValueOnce([]);
    await mount();
    expect(latest.pending).toEqual([PENDING]);

    await act(async () => { notifyWaitingChanged(); await Promise.resolve(); await Promise.resolve(); });

    expect(getReceivedMemoryQuestions).toHaveBeenCalledTimes(2);
    expect(latest.pending).toEqual([]);
  });
});

describe('sayNotNow', () => {
  it('moves the item to notNow at once and sends PUT {"status":"declined"}', async () => {
    getReceivedMemoryQuestions.mockResolvedValue([PENDING]);
    updateMemoryQuestion.mockResolvedValue({ status: 'declined' });
    await mount();
    await act(async () => { await latest.sayNotNow(PENDING); });
    expect(updateMemoryQuestion).toHaveBeenCalledWith('q1', { status: 'declined' }, 'tok');
    expect(latest.pending).toEqual([]);
    expect(latest.notNow).toEqual([PENDING]);
    expect(latest.failedId).toBeNull();
  });

  it('a refusal reverts the move and sets failedId, never silently', async () => {
    getReceivedMemoryQuestions.mockResolvedValue([PENDING]);
    updateMemoryQuestion.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    await mount();
    await act(async () => { await latest.sayNotNow(PENDING); });
    expect(latest.pending).toEqual([PENDING]);
    expect(latest.notNow).toEqual([]);
    expect(latest.failedId).toBe('q1');
  });

  it('a 404 (already gone) drops it from both lists and reads again, never a made-up state', async () => {
    getReceivedMemoryQuestions.mockResolvedValueOnce([PENDING]).mockResolvedValueOnce([]);
    updateMemoryQuestion.mockRejectedValue(Object.assign(new Error('x'), { status: 404 }));
    await mount();
    await act(async () => { await latest.sayNotNow(PENDING); });
    expect(latest.pending).toEqual([]);
    expect(latest.notNow).toEqual([]);
    expect(getReceivedMemoryQuestions).toHaveBeenCalledTimes(2);
  });
});
