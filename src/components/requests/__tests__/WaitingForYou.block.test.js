/** 039 T034 -- Block from a waiting card on Home -> Suggestions (FR-022). */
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
  getSummary: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(), dismissNote: jest.fn(),
  getSent: jest.fn(), block: jest.fn(),
}));
// 053 T010: the Hub's own memory-request questions, beside the Users ones above -- not this
// test's concern, kept empty and settled so it never contributes a card or a count.
jest.mock('../../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
}));

jest.mock('../../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
import { clearFamilyTreeCache } from '../../../hooks/useFamilyTree';
import WaitingForYou from '../WaitingForYou';
import { getSummary, getSent, block } from '../../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const RAMI = { id: 'r3', type: 'request', kind: 'friend', from: { userId: 'u2', name: 'Rami Saleh' } };
const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'Parent', preFilledWord: 'Child' };

let tree;
beforeEach(() => {
  jest.clearAllMocks();
  getSummary.mockResolvedValue({ waitingCount: 2, newest: [RAMI, LINA], confirmedNotes: [] });
  getSent.mockResolvedValue([]);
  block.mockResolvedValue(undefined);
});
afterEach(() => { act(() => tree.unmount()); });

it('Block from the ⋯ blocks the sender and the card leaves', async () => {
  await act(async () => { tree = renderer.create(<WaitingForYou accessToken="tok" />); });
  await flush();
  const root = tree.root;
  act(() => byId(root, 'request-more-r3').props.onPress());
  act(() => byId(root, 'block-sheet-block').props.onPress());
  await flush();
  expect(texts(root).join(' ')).toMatch(/Block Rami Saleh\?/);
  getSummary.mockResolvedValue({ waitingCount: 1, newest: [LINA], confirmedNotes: [] }); // the re-read after blocking
  await act(async () => { byId(root, 'block-sheet-confirm').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(block).toHaveBeenCalledWith('u2', 'tok');
  expect(root.findAllByProps({ testID: 'request-card-r3' })).toHaveLength(0);
  expect(root.findAllByProps({ testID: 'request-card-r1' }).length).toBeGreaterThan(0);
});

it('048 T027: a successful block clears the saved family tree; a failed one does not', async () => {
  await act(async () => { tree = renderer.create(<WaitingForYou accessToken="tok" />); });
  await flush();
  const root = tree.root;
  clearFamilyTreeCache.mockClear();
  block.mockRejectedValueOnce(new Error('503'));
  act(() => byId(root, 'request-more-r3').props.onPress());
  act(() => byId(root, 'block-sheet-block').props.onPress());
  await flush();
  await act(async () => { byId(root, 'block-sheet-confirm').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(clearFamilyTreeCache).not.toHaveBeenCalled();
  block.mockResolvedValue(undefined);
  await act(async () => { byId(root, 'block-sheet-confirm').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(clearFamilyTreeCache).toHaveBeenCalledTimes(1);
});
