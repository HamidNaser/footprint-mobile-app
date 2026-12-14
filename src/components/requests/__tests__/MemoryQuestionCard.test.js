/**
 * 053 T010, US2 -- MemoryQuestionCard: "<name> asks about <place>" (contracts/screens.md's
 * "Question card" row, no trailing period -- a label inside the card, not a standalone sentence,
 * per the web Task 7 correction), the message, Answer, Not now; `variant="notNow"` draws one
 * already put off as a plain label, Answer still offered.
 */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import MemoryQuestionCard from '../MemoryQuestionCard';
import { MEMORY_NOT_NOW_FAILED_TEXT } from '../requestsWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });

const ITEM = {
  id: 'q1',
  placeId: 'p1',
  placeName: 'Amman',
  message: 'What was the weather like?',
  status: 'pending',
  requestedBy: { id: 'u1', name: 'Karim Haddad', avatar: null },
};

let tree;
const mount = (props = {}) => {
  act(() => { tree = renderer.create(<MemoryQuestionCard item={ITEM} {...props} />); });
  return tree.root;
};
afterEach(() => { act(() => tree.unmount()); });

it('"Karim asks about Amman" -- no trailing period', () => {
  const root = mount();
  const line = texts(root).find((t) => t.includes('asks about'));
  expect(line).toBe('Karim asks about Amman');
  expect(line.endsWith('.')).toBe(false);
});

it('shows the message', () => {
  const root = mount();
  expect(texts(root)).toContain('What was the weather like?');
});

it('Answer and Not now are offered, and call back with the item', () => {
  const onAnswer = jest.fn();
  const onNotNow = jest.fn();
  const root = mount({ onAnswer, onNotNow });
  expect(texts(root)).toContain('Answer');
  expect(texts(root)).toContain('Not now');
  act(() => byId(root, 'memory-question-answer-q1').props.onPress());
  expect(onAnswer).toHaveBeenCalledWith(ITEM);
  act(() => byId(root, 'memory-question-notnow-q1').props.onPress());
  expect(onNotNow).toHaveBeenCalledWith(ITEM);
});

it('busy disables Not now', () => {
  const root = mount({ busy: true });
  const button = byId(root, 'memory-question-notnow-q1');
  expect(button.props.disabled).toBe(true);
});

it('failed shows the inline error text, same pattern as RequestCard', () => {
  const root = mount({ failed: true });
  expect(texts(root)).toContain(MEMORY_NOT_NOW_FAILED_TEXT);
  expect(root.findAllByProps({ testID: 'memory-question-failed-q1' }).length).toBeGreaterThan(0);
});

it('not failed shows no error text', () => {
  const root = mount({ failed: false });
  expect(texts(root)).not.toContain(MEMORY_NOT_NOW_FAILED_TEXT);
  expect(root.findAllByProps({ testID: 'memory-question-failed-q1' })).toHaveLength(0);
});

describe('variant="notNow" (the put-off list)', () => {
  it('draws a plain "Not now" label instead of the button, Answer still offered', () => {
    const onAnswer = jest.fn();
    const root = mount({ variant: 'notNow', onAnswer });
    expect(texts(root)).toContain('Answer');
    expect(texts(root)).toContain('Not now');
    expect(root.findAllByProps({ testID: 'memory-question-notnow-q1' })).toHaveLength(0);
    expect(root.findAllByProps({ testID: 'memory-question-notnow-label-q1' }).length).toBeGreaterThan(0);
    act(() => byId(root, 'memory-question-answer-q1').props.onPress());
    expect(onAnswer).toHaveBeenCalledWith(ITEM);
  });
});
