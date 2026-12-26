// 088 T010: NewRequestCard, NewSentRow, NewMemoryQuestionCard, NewSuggestionCard. White and Dark.
import React from 'react';
import { Modal, Text, TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';

let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../../services/busyRegistry', () => ({ useBusyWhile: jest.fn() }));

const { NewRequestCard } = require('../NewRequestCard');
const { NewSentRow } = require('../NewSentRow');
const { NewMemoryQuestionCard } = require('../NewMemoryQuestionCard');
const { NewSuggestionCard } = require('../NewSuggestionCard');

global.IS_REACT_ACT_ENVIRONMENT = true;
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const host = (root, id) => root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];
const disabled = (root, id) => host(root, id).props.accessibilityState.disabled;
const has = (root, id) => root.findAllByProps({ testID: id }).length > 0;
const press = (root, id) => act(() => { byId(root, id).props.onPress(); });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const FROM = { userId: 'u1', name: 'Lina Haddad' };
const FAMILY = { id: 'r1', type: 'request', kind: 'family', from: FROM, theirWord: 'Parent', preFilledWord: 'Child' };
const UNSET = { id: 'r2', type: 'request', kind: 'family', wordUnset: true, from: FROM };
const FRIEND = { id: 'r3', type: 'request', kind: 'friend', from: { userId: 'u2', name: 'Rami Saleh' } };
const CLAIM = { id: 'r4', type: 'claim', kind: 'family', from: FROM, theirWord: 'Parent' };
const CHANGE = { id: 'r5', type: 'word_change', kind: 'family', from: FROM, proposedWord: 'Parent', theirWord: 'Parent' };
const COUNTER = { id: 'r6', type: 'counter_question', kind: 'family', from: FROM, yourWord: 'Child', theirWord: 'Cousin' };
const MEMORY = { id: 'm1', requestedBy: { name: 'Sarah Nasser' }, placeName: 'Lenexa', message: 'Do you remember?' };

let tree;
const mount = (el) => { act(() => { tree = renderer.create(el); }); return tree.root; };

describe.each(['white', 'dark'])('request cards (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  afterEach(() => { act(() => tree.unmount()); });

  describe('NewRequestCard', () => {
    it('family: lines, picker, Confirm and Decline, no sheet', () => {
      const onConfirm = jest.fn(); const onDecline = jest.fn();
      const root = mount(<NewRequestCard item={FAMILY} onConfirm={onConfirm} onDecline={onDecline} />);
      const t = texts(root);
      expect(t).toContain('Lina Haddad');
      expect(t.some((s) => s.includes("Lina says: \u201CYou're my parent.\u201D"))).toBe(true);
      expect(t).toContain('Lina is your:');
      expect(t).toContain('child \u25BE');
      expect(t).toContain('Confirm');
      expect(t).toContain('Decline');
      expect(root.findAllByType(Modal)).toHaveLength(0);
      press(root, 'request-confirm-r1');
      expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'Child' });
      press(root, 'request-decline-r1');
      expect(onDecline).toHaveBeenCalledTimes(1);
    });

    it('the picker lists the words and Something else takes an own word of at most 50', () => {
      const onConfirm = jest.fn();
      const root = mount(<NewRequestCard item={FAMILY} onConfirm={onConfirm} />);
      press(root, 'request-word-r1');
      press(root, 'request-option-r1-Sibling');
      expect(texts(root)).toContain('sibling \u25BE');
      press(root, 'request-word-r1');
      press(root, 'request-option-r1-else');
      const input = root.findByType(TextInput);
      expect(input.props.maxLength).toBe(50);
      act(() => input.props.onChangeText('Godmother'));
      press(root, 'request-confirm-r1');
      expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'Other', customLabel: 'Godmother' });
    });

    it('a request with no word keeps Confirm unavailable until a word is chosen', () => {
      const onConfirm = jest.fn();
      const root = mount(<NewRequestCard item={UNSET} onConfirm={onConfirm} />);
      expect(texts(root)).toContain('Choose\u2026 \u25BE');
      expect(disabled(root, 'request-confirm-r2')).toBe(true);
      press(root, 'request-word-r2');
      press(root, 'request-option-r2-Child');
      press(root, 'request-confirm-r2');
      expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'Child' });
    });

    it('friend: its line and no picker', () => {
      const root = mount(<NewRequestCard item={FRIEND} />);
      expect(texts(root)).toContain('Rami wants to be friends.');
      expect(has(root, 'request-word-r3')).toBe(false);
    });

    it('claim, word change and counter question have their own buttons', () => {
      const onConfirm = jest.fn(); const onDecline = jest.fn(); const onWithdraw = jest.fn();
      let root = mount(<NewRequestCard item={CLAIM} onConfirm={onConfirm} onDecline={onDecline} />);
      expect(texts(root)).toContain("Yes, that's them");
      expect(texts(root)).toContain('Not them');
      press(root, 'request-confirm-r4');
      expect(onConfirm).toHaveBeenCalledWith({});
      act(() => tree.unmount());
      root = mount(<NewRequestCard item={CHANGE} onConfirm={onConfirm} onDecline={onDecline} />);
      expect(texts(root)).toContain('Confirm');
      expect(texts(root)).toContain('Decline');
      act(() => tree.unmount());
      root = mount(<NewRequestCard item={COUNTER} onConfirm={onConfirm} onWithdraw={onWithdraw} />);
      expect(texts(root).some((s) => s.startsWith('Change my word to'))).toBe(true);
      expect(texts(root)).toContain('Withdraw request');
      press(root, 'request-withdraw-r6');
      expect(onWithdraw).toHaveBeenCalledTimes(1);
      // The dots follow onBlock, and the parent omits onBlock for a counter question; none is passed here.
      expect(has(root, 'new-person-dots')).toBe(false);
      expect(has(root, 'request-line-r6')).toBe(true);
    });

    it('a family request with no word shows the name only in its line', () => {
      const root = mount(<NewRequestCard item={UNSET} />);
      expect(has(root, 'new-person-name')).toBe(false);
      expect(texts(root).some((t) => t.startsWith('Lina Haddad added you as family'))).toBe(true);
    });

    it('a card with a word shows the name and tags its line', () => {
      const root = mount(<NewRequestCard item={FAMILY} />);
      expect(has(root, 'new-person-name')).toBe(true);
      expect(has(root, 'request-line-r1')).toBe(true);
    });

    it('a declined card shows its line with Accept and Remove', () => {
      const root = mount(<NewRequestCard item={FAMILY} subtitle="Family \u00b7 declined Dec 3" confirmLabel="Accept" declineLabel="Remove" />);
      expect(texts(root)).toContain('Accept');
      expect(texts(root)).toContain('Remove');
      expect(texts(root).some((s) => s.includes('declined Dec 3'))).toBe(true);
    });

    it('shows the failed line and holds buttons while busy', () => {
      const root = mount(<NewRequestCard item={FRIEND} failed busy />);
      expect(texts(root)).toContain("Couldn't send your answer \u2014 try again");
      expect(disabled(root, 'request-decline-r3')).toBe(true);
    });

    it('the dots show "Block Lina" inside the card and Block confirms there', async () => {
      const onBlock = jest.fn();
      const checkInvitation = jest.fn().mockResolvedValue(true);
      const root = mount(<NewRequestCard item={FRIEND} onBlock={onBlock} checkInvitation={checkInvitation} />);
      expect(has(root, 'request-block-area')).toBe(false);
      expect(byId(root, 'new-person-dots').props.accessibilityLabel).toBe('More options for Rami Saleh');
      press(root, 'new-person-dots');
      expect(texts(root)).toContain('Block Rami');
      press(root, 'request-block-row');
      await flush();
      expect(texts(root)).toContain('Block Rami Saleh?');
      expect(has(root, 'request-block-reminder')).toBe(true);
      press(root, 'request-block-confirm');
      expect(onBlock).toHaveBeenCalledTimes(1);
      expect(root.findAllByType(Modal)).toHaveLength(0);
    });

    it('Cancel closes the block area and a failure is said', async () => {
      const root = mount(<NewRequestCard item={FRIEND} onBlock={jest.fn()} blockFailed />);
      press(root, 'new-person-dots');
      press(root, 'request-block-row');
      await flush();
      expect(texts(root)).toContain("Couldn't block \u2014 try again");
      press(root, 'request-block-cancel');
      expect(has(root, 'request-block-area')).toBe(false);
    });

    it('Block is held until the reminder check has answered', async () => {
      let resolve;
      const checkInvitation = () => new Promise((r) => { resolve = r; });
      const onBlock = jest.fn();
      const root = mount(<NewRequestCard item={FRIEND} onBlock={onBlock} checkInvitation={checkInvitation} />);
      press(root, 'new-person-dots');
      press(root, 'request-block-row');
      press(root, 'request-block-confirm');
      expect(onBlock).not.toHaveBeenCalled();
      await act(async () => { resolve(false); await Promise.resolve(); });
      press(root, 'request-block-confirm');
      expect(onBlock).toHaveBeenCalledTimes(1);
    });
  });

  describe('NewSentRow', () => {
    it('a sent request: title, line, not-for-them, Withdraw', () => {
      const onWithdraw = jest.fn();
      const item = { id: 's1', type: 'id', sentTo: 'a@b.com', kind: 'family', word: 'Cousin', notForThem: true };
      const root = mount(<NewSentRow item={item} onWithdraw={onWithdraw} />);
      const t = texts(root);
      expect(t).toContain('a@b.com');
      expect(t).toContain("This didn't reach the right person");
      expect(has(root, 'sent-send-again-s1')).toBe(false);
      press(root, 'sent-withdraw-s1');
      expect(onWithdraw).toHaveBeenCalledWith(item);
    });

    it('an invitation offers Send again; busy holds, failed says so', () => {
      const onSendAgain = jest.fn();
      const item = { id: 's2', type: 'invitation', kind: 'friend' };
      const root = mount(<NewSentRow item={item} failed busy onSendAgain={onSendAgain} />);
      expect(texts(root)).toContain('Invitation');
      expect(texts(root)).toContain("Couldn't do that \u2014 try again");
      expect(disabled(root, 'sent-send-again-s2')).toBe(true);
    });

    it('your question: waiting has no button; answered offers Open', () => {
      const onOpen = jest.fn();
      let root = mount(<NewSentRow kind="memory" item={{ id: 'q1', status: 'pending', requestedFrom: { name: 'Omar Nasser' } }} />);
      expect(texts(root)).toContain('Waiting for Omar');
      expect(has(root, 'sent-memory-open-q1')).toBe(false);
      act(() => tree.unmount());
      const answered = { id: 'q2', status: 'fulfilled', answerEntryId: 'e1', requestedFrom: { name: 'Omar Nasser' } };
      root = mount(<NewSentRow kind="memory" item={answered} onOpen={onOpen} />);
      expect(texts(root)).toContain('Omar answered');
      press(root, 'sent-memory-open-q2');
      expect(onOpen).toHaveBeenCalledWith(answered);
    });

    it('your suggestion is one line', () => {
      const root = mount(<NewSentRow kind="suggestion" item={{ id: 'g1', toName: 'Omar Nasser', boxName: 'Aunt Mary' }} />);
      expect(texts(root)).toContain('Waiting for Omar Nasser to answer your correction to Aunt Mary');
    });
  });

  describe('NewMemoryQuestionCard', () => {
    it('waiting: line, message, Answer and Not now; no dots', () => {
      const onAnswer = jest.fn(); const onNotNow = jest.fn();
      const root = mount(<NewMemoryQuestionCard item={MEMORY} onAnswer={onAnswer} onNotNow={onNotNow} />);
      const t = texts(root);
      expect(t).toContain('Sarah asks about Lenexa');
      expect(has(root, 'memory-question-line-m1')).toBe(true);
      expect(has(root, 'new-person-name')).toBe(false);
      expect(t).not.toContain('Sarah Nasser');
      expect(t).toContain('Do you remember?');
      expect(has(root, 'new-person-dots')).toBe(false);
      press(root, 'memory-question-answer-m1');
      expect(onAnswer).toHaveBeenCalledWith(MEMORY);
      press(root, 'memory-question-notnow-m1');
      expect(onNotNow).toHaveBeenCalledWith(MEMORY);
    });

    it('Not now variant shows the label with Answer; busy holds Not now; failed says so', () => {
      const root = mount(<NewMemoryQuestionCard item={MEMORY} variant="notNow" failed />);
      expect(has(root, 'memory-question-notnow-m1')).toBe(false);
      expect(texts(root)).toContain('Not now');
      expect(has(root, 'memory-question-answer-m1')).toBe(true);
      expect(has(root, 'memory-question-failed-m1')).toBe(true);
      act(() => tree.unmount());
      const busy = mount(<NewMemoryQuestionCard item={MEMORY} busy />);
      expect(disabled(busy, 'memory-question-notnow-m1')).toBe(true);
    });
  });

  describe('NewSuggestionCard', () => {
    const SUG = { id: 'g1', fromName: 'Omar Nasser', boxName: 'Aunt Mary', changes: { birthYear: 1923 }, current: { birthYear: 1921 }, reason: 'Her passport' };
    it('shows who, the change, the reason and answers', () => {
      const onAccept = jest.fn(); const onDecline = jest.fn();
      const root = mount(<NewSuggestionCard item={SUG} onAccept={onAccept} onDecline={onDecline} message="Offline" />);
      const t = texts(root);
      expect(t).toContain('Omar Nasser suggests a correction to Aunt Mary');
      expect(t).toContain('Born: now 1921, suggested 1923');
      expect(t).toContain('\u201CHer passport\u201D');
      expect(t).toContain('Offline');
      press(root, 'box-suggestion-accept-g1');
      expect(onAccept).toHaveBeenCalledWith(SUG);
      press(root, 'box-suggestion-decline-g1');
      expect(onDecline).toHaveBeenCalledWith(SUG);
    });

    it('holds both buttons while busy', () => {
      const root = mount(<NewSuggestionCard item={SUG} busy />);
      expect(disabled(root, 'box-suggestion-accept-g1')).toBe(true);
    });
  });
});
