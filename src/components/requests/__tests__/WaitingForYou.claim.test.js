/** 039 T065 -- claim cards in Waiting for you. */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../Avatar', () => () => null);
jest.mock('../../../services/RequestsService', () => ({
  getSummary: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(), dismissNote: jest.fn(),
  getSent: jest.fn(), block: jest.fn(), changeMyWord: jest.fn(), letGo: jest.fn(),
  confirmClaim: jest.fn(), rejectClaim: jest.fn(),
}));
// 053 T010: the Hub's own memory-request questions -- not this test's concern, kept empty and settled.
jest.mock('../../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
}));

import WaitingForYou from '../WaitingForYou';
import { getSummary, confirmClaim, rejectClaim, block } from '../../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const CLAIM = { id: 'k1', type: 'claim', kind: 'family', from: { userId: 'u9', name: 'Dana M.' }, wordUnset: true };

let tree;
const mount = async () => {
  await act(async () => { tree = renderer.create(<WaitingForYou accessToken="tok" />); });
  await flush();
  return tree.root;
};
beforeEach(() => {
  jest.clearAllMocks();
  getSummary.mockResolvedValue({ waitingCount: 1, newest: [CLAIM], confirmedNotes: [] });
  confirmClaim.mockResolvedValue({});
  rejectClaim.mockResolvedValue(null);
  block.mockResolvedValue(null);
});
afterEach(() => { act(() => tree.unmount()); });

it('shows the claim card, and Yes sends the chosen word to confirmClaim', async () => {
  const root = await mount();
  expect(texts(root)).toContain('Dana M. opened your invitation. Is this who you meant?');
  act(() => byId(root, 'request-word-k1').props.onPress());
  act(() => byId(root, 'request-option-k1-Parent').props.onPress());
  await act(async () => { byId(root, 'request-confirm-k1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(confirmClaim).toHaveBeenCalledWith('k1', { relationship: 'Parent' }, 'tok');
});

it('Not them calls rejectClaim', async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-decline-k1').props.onPress(); await Promise.resolve(); });
  await flush();
  expect(rejectClaim).toHaveBeenCalledWith('k1', 'tok');
});

it('the card has a more menu for Block', async () => {
  const root = await mount();
  expect(byId(root, 'request-more-k1')).toBeTruthy();
});
