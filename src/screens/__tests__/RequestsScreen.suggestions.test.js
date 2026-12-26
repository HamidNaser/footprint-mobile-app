/** 072 T027 (US7.3, US7.4, R10): suggested corrections in the Requests lists. */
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
  getSentMemoryQuestions: jest.fn().mockResolvedValue([]),
}));
jest.mock('../../services/FamilyService', () => ({
  getSuggestions: jest.fn(), acceptSuggestion: jest.fn(), declineSuggestion: jest.fn(),
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import RequestsScreen from '../RequestsScreen';
import { useAuth } from '../../context/AuthContext';
import { getWaiting, getSent, getDeclined } from '../../services/RequestsService';
import { getSuggestions, acceptSuggestion, declineSuggestion } from '../../services/FamilyService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const has = (root, id) => root.findAll((n) => n.props?.testID === id).length > 0;
const flush = async () => { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); };

const TO_ANSWER = {
  id: 's1', boxId: 'b1', boxName: 'Hamza', fromName: 'Mira', toName: 'Yusuf', status: 'pending',
  changes: { birthYear: 1923 }, before: { birthYear: 1921 }, current: { name: 'Hamza', birthYear: 1921, deathYear: 2019 },
  reason: 'His headstone says 1923',
};
const SENT = (status, extra) => ({ id: 's2', boxId: 'b2', boxName: 'Rana', fromName: 'Lina', toName: 'Omar', status, changes: { name: 'Rana S' }, ...extra });

let tree;
const mount = async () => {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  act(() => { tree = renderer.create(<RequestsScreen navigation={navigation} />); });
  await flush();
  return tree.root;
};
beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok', user: { firstName: 'Lina' } });
  getWaiting.mockResolvedValue([]);
  getSent.mockResolvedValue([]);
  getDeclined.mockResolvedValue([]);
  getSuggestions.mockResolvedValue({ toAnswer: [TO_ANSWER], sent: [] });
});
afterEach(() => { act(() => tree.unmount()); });

describe('as the adder (For you)', () => {
  it('shows who it is from, what the box says now next to the suggestion, the reason, Accept and Decline', async () => {
    const root = await mount();
    const all = texts(root).join(' | ');
    expect(all).toContain('Mira suggests a correction to Hamza');
    expect(all).toContain('Born: now 1921, suggested 1923');
    expect(all).toContain('His headstone says 1923');
    expect(has(root, 'box-suggestion-accept-s1')).toBe(true);
    expect(has(root, 'box-suggestion-decline-s1')).toBe(true);
    expect(texts(root)).toContain('For you (1)');
    expect(texts(root)).not.toContain('Nothing is waiting for you.');
  });

  it('Accept sends the answer and reads the list again', async () => {
    acceptSuggestion.mockResolvedValue({ id: 's1', status: 'accepted' });
    const root = await mount();
    getSuggestions.mockResolvedValue({ toAnswer: [], sent: [] });
    await act(async () => { byId(root, 'box-suggestion-accept-s1').props.onPress(); });
    await flush();
    expect(acceptSuggestion).toHaveBeenCalledWith('tok', 's1');
    expect(has(root, 'box-suggestion-card-s1')).toBe(false);
  });

  it('Decline sends the answer', async () => {
    declineSuggestion.mockResolvedValue({ id: 's1', status: 'declined' });
    const root = await mount();
    await act(async () => { byId(root, 'box-suggestion-decline-s1').props.onPress(); });
    expect(declineSuggestion).toHaveBeenCalledWith('tok', 's1');
  });

  it.each([
    ['no_longer_fits', 'These years no longer fit the box as it is now. You can decline it.', true],
    ['answered', 'This was already answered.', false],
    ['box_gone', 'That box was deleted, so there is nothing to change.', false],
  ])('a 409 %s says so in plain words', async (reason, sentence, stays) => {
    acceptSuggestion.mockRejectedValue(Object.assign(new Error('x'), { status: 409, reason }));
    const root = await mount();
    if (!stays) getSuggestions.mockResolvedValue({ toAnswer: [], sent: [] });
    await act(async () => { byId(root, 'box-suggestion-accept-s1').props.onPress(); });
    await flush();
    if (stays) {
      expect(byId(root, 'box-suggestion-message-s1').props.children).toBe(sentence);
      expect(has(root, 'box-suggestion-card-s1')).toBe(true);
    } else {
      expect(getSuggestions).toHaveBeenCalledTimes(2);
    }
  });

  it('a list that cannot be read says so and offers Try again, never "nothing is waiting"', async () => {
    getSuggestions.mockRejectedValue(Object.assign(new Error('x'), { status: 503 }));
    const root = await mount();
    expect(has(root, 'requests-suggestions-retry')).toBe(true);
    expect(texts(root)).not.toContain('Nothing is waiting for you.');
  });
});

describe('as the sender (Sent)', () => {
  const sentTexts = async (item) => {
    getSuggestions.mockResolvedValue({ toAnswer: [], sent: [item] });
    const root = await mount();
    act(() => byId(root, 'requests-tab-sent').props.onPress());
    return texts(root).join(' | ');
  };
  it('waiting', async () => {
    expect(await sentTexts(SENT('pending'))).toContain('Waiting for Omar to answer your correction to Rana');
  });
  it('accepted', async () => {
    expect(await sentTexts(SENT('accepted'))).toContain('Omar accepted your correction to Rana. The box now shows it.');
  });
  it('declined', async () => {
    expect(await sentTexts(SENT('declined'))).toContain('Omar declined your correction to Rana. The box is unchanged.');
  });
});
