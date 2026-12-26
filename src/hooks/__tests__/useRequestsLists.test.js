/** 088 T003 -- the logic moved out of Classic's RequestsScreen: lists, counts and every action. */
jest.mock('../../services/RequestsService', () => ({
  getWaiting: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(),
  getSent: jest.fn(), getDeclined: jest.fn(), withdraw: jest.fn(), withdrawInvitation: jest.fn(),
  acceptLater: jest.fn(), remove: jest.fn(), block: jest.fn(), sendAgain: jest.fn(),
  changeMyWord: jest.fn(), letGo: jest.fn(), confirmClaim: jest.fn(), rejectClaim: jest.fn(),
  confirmProposal: jest.fn(), declineProposal: jest.fn(),
}));
jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
  getSentMemoryQuestions: jest.fn().mockResolvedValue([]),
}));
jest.mock('../useBoxSuggestions', () => ({ useBoxSuggestions: () => ({ status: 'ready', toAnswer: [{ id: 's1' }], sent: [], refresh: jest.fn() }) }));
jest.mock('../useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../services/FamilyService', () => ({ acceptSuggestion: jest.fn(), declineSuggestion: jest.fn() }));
jest.mock('../../components/requests/invitationShare', () => ({ shareInvitation: jest.fn(() => Promise.resolve()), senderNameOf: () => 'Me' }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import {
  getWaiting, respondFamily, getSent, getDeclined, withdraw, withdrawInvitation, acceptLater, remove, block, sendAgain,
  confirmProposal, letGo,
} from '../../services/RequestsService';
import { clearFamilyTreeCache } from '../useFamilyTree';
import { shareInvitation } from '../../components/requests/invitationShare';
import { INVITATION_ALREADY_OPENED_TEXT } from '../../components/requests/requestsWording';
import { useRequestsLists } from '../useRequestsLists';

global.IS_REACT_ACT_ENVIRONMENT = true;

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
function mount() {
  const ref = { current: null };
  function Probe() { ref.current = useRequestsLists('tok', { name: 'Me' }); return null; }
  act(() => { renderer.create(<Probe />); });
  return ref;
}
const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina' } };
const WORD = { id: 'w1', type: 'word_change', kind: 'family', from: { userId: 'u2', name: 'Omar' } };
const OTHER = { id: 'x1', type: 'counter', from: { userId: 'u3' } };

beforeEach(() => {
  jest.clearAllMocks();
  getWaiting.mockResolvedValue([LINA, OTHER]);
  getSent.mockResolvedValue([{ id: 's1', type: 'invitation' }, { id: 's2', type: 'request' }]);
  getDeclined.mockResolvedValue([{ id: 'd1', from: { userId: 'u9' } }]);
});

it('reads the three lists and counts only carded items, plus suggestions', async () => {
  const ref = mount();
  await flush();
  expect(ref.current.cards).toEqual([LINA]);
  expect(ref.current.counts).toEqual({ forYou: 2, sent: 2, declined: 1 });
});

it('counts for Sent and Declined are null until read, and a failed list is flagged', async () => {
  getSent.mockRejectedValue(new Error('x'));
  getDeclined.mockReturnValue(new Promise(() => {}));
  getWaiting.mockRejectedValue(new Error('x'));
  const ref = mount();
  await flush();
  expect(ref.current.failed).toBe(true);
  expect(ref.current.items).toBeNull();
  expect(ref.current.sentFailed).toBe(true);
  expect(ref.current.counts.sent).toBeNull();
  expect(ref.current.counts.declined).toBeNull();
});

it('answering sends the body, notes an awaiting-sender answer and drops the card', async () => {
  respondFamily.mockResolvedValue({ status: 'awaiting_sender' });
  const ref = mount();
  await flush();
  await act(async () => { await ref.current.answer(LINA, { accept: true }); });
  expect(respondFamily).toHaveBeenCalledWith('r1', { accept: true }, 'tok');
  expect(ref.current.agreeNotes).toEqual([{ id: 'r1', name: 'Lina' }]);
  expect(ref.current.cards).toEqual([]);
  expect(ref.current.busyId).toBeNull();
});

it('a failed answer marks the card failed; a 404 drops it and reads again', async () => {
  respondFamily.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 500 }));
  const ref = mount();
  await flush();
  await act(async () => { await ref.current.answer(LINA, {}); });
  expect(ref.current.failedId).toBe('r1');
  respondFamily.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 404 }));
  await act(async () => { await ref.current.answer(LINA, {}); });
  expect(getWaiting).toHaveBeenCalledTimes(2);
});

it('word_required on a word change asks for my own word', async () => {
  getWaiting.mockResolvedValue([WORD]);
  confirmProposal.mockRejectedValue(Object.assign(new Error('x'), { status: 400, code: 'word_required' }));
  const ref = mount();
  await flush();
  await act(async () => { await ref.current.answer(WORD, {}); });
  expect(ref.current.wordRequiredId).toBe('w1');
  expect(ref.current.failedId).toBeNull();
});

it('a counter question with no body is a withdrawal (letGo)', async () => {
  const COUNTER = { id: 'c1', type: 'counter_question', kind: 'family', from: { name: 'A' } };
  getWaiting.mockResolvedValue([COUNTER]);
  letGo.mockResolvedValue({});
  const ref = mount();
  await flush();
  await act(async () => { await ref.current.answer(COUNTER, null); });
  expect(letGo).toHaveBeenCalledWith('c1', 'tok');
});

it('withdraw uses the invitation call for an invitation and the request call otherwise; the row leaves', async () => {
  withdrawInvitation.mockResolvedValue(null);
  withdraw.mockResolvedValue(null);
  const ref = mount();
  await flush();
  await act(async () => { await ref.current.doWithdraw({ id: 's1', type: 'invitation' }); });
  expect(withdrawInvitation).toHaveBeenCalledWith('s1', 'tok');
  await act(async () => { await ref.current.doWithdraw({ id: 's2', type: 'request' }); });
  expect(withdraw).toHaveBeenCalledWith('s2', 'tok');
  expect(ref.current.sent).toEqual([]);
});

it('send again shares the new link; a 404 says it was already opened and drops the row', async () => {
  sendAgain.mockResolvedValueOnce({ url: 'u' });
  const ref = mount();
  await flush();
  await act(async () => { await ref.current.doSendAgain({ id: 's1' }); });
  expect(shareInvitation).toHaveBeenCalledWith('Me', 'u');
  getSent.mockResolvedValue([{ id: 's2', type: 'request' }]); // the re-read after the 404
  sendAgain.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 404 }));
  await act(async () => { await ref.current.doSendAgain({ id: 's1' }); });
  expect(ref.current.sentNotice).toBe(INVITATION_ALREADY_OPENED_TEXT);
  expect(ref.current.sent.map((n) => n.id)).toEqual(['s2']);
});

it('accept later drops the accept flag; remove leaves the row', async () => {
  acceptLater.mockResolvedValue(null);
  remove.mockResolvedValue(null);
  const ref = mount();
  await flush();
  await act(async () => { await ref.current.doAcceptLater({ id: 'd1' }, { accept: true, relationship: 'Child' }); });
  expect(acceptLater).toHaveBeenCalledWith('d1', { relationship: 'Child' }, 'tok');
  expect(ref.current.declined).toEqual([]);
  getDeclined.mockResolvedValue([{ id: 'd2' }]);
  await act(async () => { await ref.current.loadDeclined(); });
  await act(async () => { await ref.current.doRemove({ id: 'd2' }); });
  expect(remove).toHaveBeenCalledWith('d2', 'tok');
  expect(ref.current.declined).toEqual([]);
});

it('block blocks the sender, clears the family tree cache and removes the card; failure is flagged', async () => {
  block.mockResolvedValueOnce(null);
  const ref = mount();
  await flush();
  await act(async () => { await ref.current.blockProps(LINA, ref.current.setItems).onBlock(); });
  expect(block).toHaveBeenCalledWith('u1', 'tok');
  expect(clearFamilyTreeCache).toHaveBeenCalled();
  expect(ref.current.cards).toEqual([]);
  block.mockRejectedValueOnce(new Error('x'));
  await act(async () => { await ref.current.blockProps(OTHER, ref.current.setItems).onBlock(); });
  expect(ref.current.blockProps(OTHER, ref.current.setItems).blockFailed).toBe(true);
});
