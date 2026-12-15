/**
 * 053 T010, US2, R9 -- RequestsScreen's Hub side: "For you" joins the Hub's pending questions to
 * the Users waiting list under one combined count; "Declined" joins the viewer's own put-off
 * ones, labelled Not now (contracts/screens.md) rather than the connection-request "declined"
 * wording. Each source fails on its own; Not now sends PUT {"status":"declined"}, with a visible
 * per-card error on a refusal.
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
  getReceivedMemoryQuestions: jest.fn(),
  updateMemoryQuestion: jest.fn(),
  getSentMemoryQuestions: jest.fn().mockResolvedValue([]),
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import RequestsScreen from '../RequestsScreen';
import { useAuth } from '../../context/AuthContext';
import { getWaiting, getSent, getDeclined } from '../../services/RequestsService';
import { getReceivedMemoryQuestions, updateMemoryQuestion } from '../../services/MemoryQuestionsService';
import { MEMORY_NOT_NOW_FAILED_TEXT } from '../../components/requests/requestsWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); }); };
const openTab = (root, key) => act(() => byId(root, `requests-tab-${key}`).props.onPress());

const Q1 = {
  id: 'q1', status: 'pending', placeId: 'place-9', placeName: 'Amman', message: 'Tell me more',
  requestedBy: { id: 'u9', name: 'Karim' },
};
const Q2 = { id: 'q2', status: 'declined', placeName: 'Beirut', message: 'More', requestedBy: { id: 'u8', name: 'Rami' } };

let tree;
const mount = async (props = {}) => {
  act(() => { tree = renderer.create(<RequestsScreen navigation={{ goBack: jest.fn() }} {...props} />); });
  await flush();
  return tree.root;
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok', user: { firstName: 'Lina', lastName: 'Haddad' } });
  getWaiting.mockResolvedValue([]);
  getSent.mockResolvedValue([]);
  getDeclined.mockResolvedValue([]);
  getReceivedMemoryQuestions.mockResolvedValue([]);
});
afterEach(() => { act(() => tree.unmount()); });

it('combines the Hub pending count into "For you (n)"', async () => {
  getWaiting.mockResolvedValue([]);
  getReceivedMemoryQuestions.mockResolvedValue([Q1]);
  const root = await mount();
  expect(texts(root)).toContain('For you (1)');
  expect(getReceivedMemoryQuestions).toHaveBeenCalledWith('tok');
});

it('shows the Hub question card under "For you", with Answer and Not now', async () => {
  getReceivedMemoryQuestions.mockResolvedValue([Q1]);
  const root = await mount();
  expect(byId(root, 'memory-question-card-q1')).toBeTruthy();
  expect(texts(root)).toContain('Karim asks about Amman');
  expect(texts(root)).toContain('Answer');
  expect(texts(root)).toContain('Not now');
});

it('combines the Hub notNow count into "Declined (n)", and labels the row Not now', async () => {
  getReceivedMemoryQuestions.mockResolvedValue([Q2]);
  const root = await mount();
  expect(texts(root)).toContain('Declined (1)');
  openTab(root, 'declined');
  await flush();
  expect(byId(root, 'memory-question-card-q2')).toBeTruthy();
  expect(root.findAllByProps({ testID: 'memory-question-notnow-label-q2' }).length).toBeGreaterThan(0);
  // never the connection-request "declined" wording for a Hub row
  expect(texts(root).some((t) => /declined [A-Z][a-z]{2} \d/.test(t))).toBe(false);
});

describe('each source fails independently', () => {
  it('a Hub failure on "For you" never blanks the Users waiting list', async () => {
    const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' } };
    getWaiting.mockResolvedValue([LINA]);
    getReceivedMemoryQuestions.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
    const root = await mount();
    expect(byId(root, 'request-confirm-r1')).toBeTruthy();
    expect(root.findAllByProps({ testID: 'requests-hub-retry' }).length).toBeGreaterThan(0);
    expect(texts(root)).toContain('For you (1)');
  });

  it('a Users "For you" failure never blanks the Hub questions', async () => {
    getWaiting.mockRejectedValue(new Error('503'));
    getReceivedMemoryQuestions.mockResolvedValue([Q1]);
    const root = await mount();
    expect(byId(root, 'memory-question-card-q1')).toBeTruthy();
    expect(root.findAllByProps({ testID: 'requests-retry' }).length).toBeGreaterThan(0);
  });

  it('a Hub failure on "Declined" never blanks the Users declined list', async () => {
    const NADIA = { id: 'd1', kind: 'friend', from: { userId: 'u9', name: 'Nadia Khoury' }, declinedAt: '2026-11-28T12:00:00Z' };
    getDeclined.mockResolvedValue([NADIA]);
    getReceivedMemoryQuestions.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
    const root = await mount();
    openTab(root, 'declined');
    await flush();
    expect(texts(root)).toContain('Nadia Khoury');
    expect(root.findAllByProps({ testID: 'requests-hub-retry' }).length).toBeGreaterThan(0);
  });
});

describe('Answer (053 T011)', () => {
  it('opens PlaceMemory locked to the asker, carrying the request id, from "For you"', async () => {
    getReceivedMemoryQuestions.mockResolvedValue([Q1]);
    const navigate = jest.fn();
    const root = await mount({ navigation: { goBack: jest.fn(), navigate } });
    await act(async () => { byId(root, 'memory-question-answer-q1').props.onPress(); });
    expect(navigate).toHaveBeenCalledWith('PlaceMemory', {
      place: { id: 'place-9', name: 'Amman' },
      lockedPerson: { userId: 'u9', name: 'Karim' },
      answersRequestId: 'q1',
    });
  });

  it('opens PlaceMemory the same way from a put-off ("Not now") question under "Declined"', async () => {
    getReceivedMemoryQuestions.mockResolvedValue([Q2]);
    const navigate = jest.fn();
    const root = await mount({ navigation: { goBack: jest.fn(), navigate } });
    openTab(root, 'declined');
    await flush();
    await act(async () => { byId(root, 'memory-question-answer-q2').props.onPress(); });
    expect(navigate).toHaveBeenCalledWith('PlaceMemory', {
      place: { id: undefined, name: 'Beirut' },
      lockedPerson: { userId: 'u8', name: 'Rami' },
      answersRequestId: 'q2',
    });
  });
});

describe('Not now', () => {
  it('sends PUT {"status":"declined"}; the card leaves "For you" at once', async () => {
    getReceivedMemoryQuestions.mockResolvedValue([Q1]);
    updateMemoryQuestion.mockResolvedValue({ status: 'declined' });
    const root = await mount();
    await act(async () => { byId(root, 'memory-question-notnow-q1').props.onPress(); });
    await flush();
    expect(updateMemoryQuestion).toHaveBeenCalledWith('q1', { status: 'declined' }, 'tok');
    expect(root.findAllByProps({ testID: 'memory-question-card-q1' })).toHaveLength(0);
  });

  it('a FAILED Not now shows a visible per-card error', async () => {
    getReceivedMemoryQuestions.mockResolvedValue([Q1]);
    updateMemoryQuestion.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    const root = await mount();
    await act(async () => { byId(root, 'memory-question-notnow-q1').props.onPress(); });
    await flush();
    expect(byId(root, 'memory-question-card-q1')).toBeTruthy();
    expect(texts(root)).toContain(MEMORY_NOT_NOW_FAILED_TEXT);
  });

  it('a succeeded Not now shows no error', async () => {
    getReceivedMemoryQuestions.mockResolvedValue([Q1]);
    updateMemoryQuestion.mockResolvedValue({ status: 'declined' });
    const root = await mount();
    await act(async () => { byId(root, 'memory-question-notnow-q1').props.onPress(); });
    await flush();
    expect(texts(root)).not.toContain(MEMORY_NOT_NOW_FAILED_TEXT);
  });
});
