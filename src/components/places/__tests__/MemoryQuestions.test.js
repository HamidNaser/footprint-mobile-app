/**
 * 053 T010, US2, R9 -- real per-memory questions on MemoryCard and MemoryDetailModal. A
 * `questions` prop (even an empty array) means "this is the real Hub answer" and the seeded mock
 * (`getQuestionsForMemory`) is never consulted; `undefined` keeps the mock fallback for callers
 * not yet wired up. Real questions are drawn as the actual `MemoryQuestionCard` (Answer / Not
 * now), not a collapsed badge that opens an alert.
 */
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: () => ReactLib.createElement(View, { testID: 'derivative-image' }) };
});

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import MemoryCard from '../MemoryCard';
import MemoryDetailModal from '../MemoryDetailModal';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);

const Q1 = { id: 'q1', status: 'pending', placeName: 'Amman', message: 'Tell me more', requestedBy: { id: 'u9', name: 'Karim' } };

// "m1" is a seeded mock memory with one pending question (friend_mike), owned by "me" --
// data/placesData.js's MEMORY_QUESTIONS -- so the fallback branch has something to show.
const myMemory = {
  id: 'm1',
  entryId: 'm1',
  author: { id: 'me', name: 'You', relationship: 'self' },
  media: [{ id: 'p1', uri: 'x' }],
  caption: 'A day out',
  date: '2024-02-15',
  isCurrentUser: true,
};

describe('MemoryCard', () => {
  let tree;
  const mount = (props) => {
    act(() => { tree = renderer.create(<MemoryCard memory={myMemory} {...props} />); });
    return tree.root;
  };
  afterEach(() => { act(() => tree.unmount()); });

  it('with real questions (an array), draws the real question cards -- Answer and Not now', () => {
    const onAnswerRealQuestion = jest.fn();
    const onNotNowQuestion = jest.fn();
    const root = mount({ questions: [Q1], onAnswerRealQuestion, onNotNowQuestion });
    expect(root.findAllByProps({ testID: 'memory-question-card-q1' }).length).toBeGreaterThan(0);
    expect(texts(root)).toContain('Karim asks about Amman');
    act(() => root.findByProps({ testID: 'memory-question-answer-q1' }).props.onPress());
    expect(onAnswerRealQuestion).toHaveBeenCalledWith(Q1);
    act(() => root.findByProps({ testID: 'memory-question-notnow-q1' }).props.onPress());
    expect(onNotNowQuestion).toHaveBeenCalledWith(Q1);
    // never the old collapsed badge-and-alert style once real questions are wired
    expect(texts(root).some((t) => /asked about this/.test(t))).toBe(false);
  });

  it('real questions, empty array: shows no question at all -- never the mock', () => {
    const root = mount({ questions: [] });
    expect(root.findAllByProps({ testID: 'memory-question-card-q1' })).toHaveLength(0);
    expect(texts(root).some((t) => /asked about this/.test(t))).toBe(false);
  });

  it('questions omitted (undefined): falls back to the seeded mock, unchanged', () => {
    const root = mount({});
    expect(texts(root).some((t) => /asked about this/.test(t))).toBe(true);
    expect(root.findAllByProps({ testID: 'memory-question-card-q1' })).toHaveLength(0);
  });
});

describe('MemoryDetailModal', () => {
  let tree;
  const mount = (props) => {
    act(() => { tree = renderer.create(<MemoryDetailModal memory={myMemory} place={{ name: 'Amman' }} {...props} />); });
    return tree.root;
  };
  afterEach(() => { act(() => tree.unmount()); });

  it('with real questions, draws the real question cards', () => {
    const onAnswerRealQuestion = jest.fn();
    const onNotNowQuestion = jest.fn();
    const root = mount({ questions: [Q1], onAnswerRealQuestion, onNotNowQuestion });
    expect(root.findAllByProps({ testID: 'memory-question-card-q1' }).length).toBeGreaterThan(0);
    act(() => root.findByProps({ testID: 'memory-question-notnow-q1' }).props.onPress());
    expect(onNotNowQuestion).toHaveBeenCalledWith(Q1);
  });

  it('real questions, empty array: shows no Questions section', () => {
    const root = mount({ questions: [] });
    expect(texts(root)).not.toContain('Questions');
  });

  it('questions omitted: falls back to the seeded mock list (read-only, as before)', () => {
    const root = mount({});
    expect(texts(root)).toContain('Questions');
    expect(root.findAllByProps({ testID: 'memory-question-card-q1' })).toHaveLength(0);
  });
});
