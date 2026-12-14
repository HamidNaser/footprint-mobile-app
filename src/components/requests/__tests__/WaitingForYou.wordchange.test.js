/** 039 T056 -- word changes on Home -> Suggestions. */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../Avatar', () => () => null);
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('../../../services/RequestsService', () => ({
  getSummary: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(), dismissNote: jest.fn(),
  getSent: jest.fn(), block: jest.fn(), changeMyWord: jest.fn(), letGo: jest.fn(),
  confirmProposal: jest.fn(), declineProposal: jest.fn(),
}));
// 053 T010: the Hub's own memory-request questions -- not this test's concern, kept empty and settled.
jest.mock('../../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
}));

import WaitingForYou from '../WaitingForYou';
import { getSummary, confirmProposal, declineProposal } from '../../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const WORD = { id: 'w1', type: 'word_change', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'father', proposedWord: 'StepParent' };

let tree;
const mount = async () => {
  await act(async () => { tree = renderer.create(<WaitingForYou accessToken="tok" />); });
  await flush();
  return tree.root;
};
beforeEach(() => {
  jest.clearAllMocks();
  getSummary.mockResolvedValue({ waitingCount: 1, newest: [WORD], confirmedNotes: [] });
  confirmProposal.mockResolvedValue({});
  declineProposal.mockResolvedValue(undefined);
});
afterEach(() => { act(() => tree.unmount()); });

it('shows a word_change card (not filtered out) and Confirm answers it with the link id', async () => {
  const root = await mount();
  expect(texts(root)).toContain('Lina now says: \u201CYou\'re my step-parent.\u201D (was: father)');
  await act(async () => { byId(root, 'request-confirm-w1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(confirmProposal).toHaveBeenCalledWith('w1', {}, 'tok');
});

it('Decline calls declineProposal', async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-decline-w1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(declineProposal).toHaveBeenCalledWith('w1', 'tok');
});

it('on 400 word_required the card stays and shows my own word list; the chosen word is then sent', async () => {
  const err = Object.assign(new Error('x'), { status: 400, code: 'word_required' });
  confirmProposal.mockRejectedValueOnce(err);
  const root = await mount();
  await act(async () => { byId(root, 'request-confirm-w1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(texts(root)).toContain('Lina is your:');
  expect(texts(root)).not.toContain("Couldn't send your answer \u2014 try again");
  expect(byId(root, 'request-confirm-w1').props.disabled).toBe(true);
  act(() => byId(root, 'request-word-w1').props.onPress());
  act(() => byId(root, 'request-option-w1-Child').props.onPress());
  await act(async () => { byId(root, 'request-confirm-w1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(confirmProposal).toHaveBeenLastCalledWith('w1', { relationship: 'Child' }, 'tok');
});
