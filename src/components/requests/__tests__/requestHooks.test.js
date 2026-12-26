/** 088 T004 -- the logic moved out of the Add someone, Invite link, Change word, Remove and Block sheets keeps its behaviour. */
jest.mock('../../../services/RequestsService', () => ({
  sendFamily: jest.fn(),
  sendFriend: jest.fn(),
  createLink: jest.fn(),
  proposeWord: jest.fn(),
  withdrawProposal: jest.fn(),
  block: jest.fn(),
}));
jest.mock('../invitationShare', () => ({ shareInvitation: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../../services/busyRegistry', () => ({ useBusyWhile: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import {
  sendFamily, sendFriend, createLink, proposeWord, withdrawProposal, block,
} from '../../../services/RequestsService';
import { shareInvitation } from '../invitationShare';
import { clearFamilyTreeCache } from '../../../hooks/useFamilyTree';
import { useBusyWhile } from '../../../services/busyRegistry';
import { useAddSomeone } from '../useAddSomeone';
import { useInviteLink } from '../useInviteLink';
import { useChangeWord } from '../useChangeWord';
import { useRemovePerson } from '../useRemovePerson';
import { useBlockPerson, useBlockAction } from '../useBlockPerson';
import { labelFor } from '../../family/PersonSheet';

global.IS_REACT_ACT_ENVIRONMENT = true;

function mount(useIt, initial) {
  const ref = { current: null };
  function Probe(props) { ref.current = useIt(props); return null; }
  let tree;
  act(() => { tree = renderer.create(<Probe {...initial} />); });
  return { ref, tree, rerender: (p) => act(() => { tree.update(<Probe {...p} />); }) };
}
const call = async (fn) => { await act(async () => { await fn(); }); };

beforeEach(() => jest.clearAllMocks());

describe('useAddSomeone', () => {
  it('an email needs no word; the request carries the identifier and a link answer', async () => {
    sendFamily.mockResolvedValue({ invitation: { url: 'https://x/i' } });
    const { ref } = mount(useAddSomeone, { visible: true, kind: 'family', accessToken: 't', senderName: 'Ann' });
    expect(ref.current.disabled).toBe(true);
    act(() => ref.current.setIdentifier(' a@b.co '));
    expect(ref.current.disabled).toBe(false);
    await call(() => ref.current.send());
    expect(sendFamily).toHaveBeenCalledWith({ relatedUserIdentifier: 'a@b.co' }, 't');
    expect(ref.current.sent).toEqual({ email: true, url: 'https://x/i' });
    ref.current.inviteSent();
    expect(shareInvitation).toHaveBeenCalledWith('Ann', 'https://x/i');
  });

  it('an ID needs a word; an own word is sent as Other with its label', async () => {
    sendFamily.mockResolvedValue({});
    const { ref } = mount(useAddSomeone, { visible: true, kind: 'family', accessToken: 't' });
    act(() => ref.current.setIdentifier('FP123'));
    expect(ref.current.disabled).toBe(true);
    act(() => ref.current.choose('else'));
    expect(ref.current.disabled).toBe(true);
    act(() => ref.current.setOwnWord(' Pal '));
    expect(ref.current.disabled).toBe(false);
    await call(() => ref.current.send());
    expect(sendFamily).toHaveBeenCalledWith({ relatedUserIdentifier: 'FP123', relationship: 'Other', customLabel: 'Pal' }, 't');
    expect(ref.current.sent).toEqual({ email: false, url: null });
  });

  it('a friend sends only the identifier; a failure keeps the code and holds typing', async () => {
    sendFriend.mockRejectedValue({ code: 'nope' });
    const { ref } = mount(useAddSomeone, { visible: true, kind: 'friend', accessToken: 't' });
    act(() => ref.current.setIdentifier('x@y.z'));
    expect(useBusyWhile).toHaveBeenLastCalledWith(true, 'typing');
    await call(() => ref.current.send());
    expect(sendFriend).toHaveBeenCalledWith({ friendIdentifier: 'x@y.z' }, 't');
    expect(ref.current.failed).toBe(true);
    expect(ref.current.errorCode).toBe('nope');
    expect(ref.current.sent).toBeNull();
  });

  it('inviteSent without a link calls onSendInvitation with the kind', () => {
    const onSendInvitation = jest.fn();
    const { ref } = mount(useAddSomeone, { visible: true, kind: 'friend', accessToken: 't', onSendInvitation });
    ref.current.inviteSent();
    expect(onSendInvitation).toHaveBeenCalledWith('friend');
  });
});

describe('useInviteLink', () => {
  it('Skip makes a plain link, shares it, then closes', async () => {
    createLink.mockResolvedValue({ url: 'https://l' });
    const onClose = jest.fn();
    const { ref } = mount(useInviteLink, { visible: true, kind: 'family', accessToken: 't', senderName: 'Ann', onClose });
    await call(() => ref.current.make(null));
    expect(createLink).toHaveBeenCalledWith({ kind: 'family' }, 't');
    expect(shareInvitation).toHaveBeenCalledWith('Ann', 'https://l');
    expect(onClose).toHaveBeenCalled();
  });

  it('an own word is held until typed; a friend sends a category', async () => {
    createLink.mockResolvedValue({ url: 'u' });
    const fam = mount(useInviteLink, { visible: true, kind: 'family', accessToken: 't' });
    act(() => fam.ref.current.setChoice('else'));
    expect(fam.ref.current.ready).toBe(false);
    act(() => fam.ref.current.setOwnWord('Pal'));
    expect(fam.ref.current.ready).toBe(true);
    await call(() => fam.ref.current.make('else'));
    expect(createLink).toHaveBeenLastCalledWith({ kind: 'family', relationship: 'Other', customLabel: 'Pal' }, 't');
    const fr = mount(useInviteLink, { visible: true, kind: 'friend', accessToken: 't' });
    await call(() => fr.ref.current.make('Work'));
    expect(createLink).toHaveBeenLastCalledWith({ kind: 'friend', category: 'Work' }, 't');
  });

  it('a refused link says why, shares nothing and does not close', async () => {
    createLink.mockRejectedValue({ code: 'bad' });
    const onClose = jest.fn();
    const { ref } = mount(useInviteLink, { visible: true, kind: 'family', accessToken: 't', onClose });
    await call(() => ref.current.make(null));
    expect(ref.current.failed).toBe(true);
    expect(ref.current.errorCode).toBe('bad');
    expect(shareInvitation).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('useChangeWord', () => {
  const target = { linkId: 'L1', name: 'Karim' };

  it('opens on a waiting proposal, and Withdraw closes', async () => {
    withdrawProposal.mockResolvedValue(undefined);
    const onClose = jest.fn();
    const { ref } = mount(useChangeWord, { target, accessToken: 't', pending: { word: 'uncle' }, onClose });
    expect(ref.current.waiting).toBe('uncle');
    await call(() => ref.current.withdraw());
    expect(withdrawProposal).toHaveBeenCalledWith('L1', 't');
    expect(onClose).toHaveBeenCalled();
  });

  it('asking needs a choice; a listed word is proposed and then waits', async () => {
    proposeWord.mockResolvedValue(undefined);
    const onProposed = jest.fn();
    const { ref } = mount(useChangeWord, { target, accessToken: 't', pending: null, onProposed });
    expect(ref.current.canAsk).toBe(false);
    act(() => ref.current.setChoice('else'));
    expect(ref.current.canAsk).toBe(false);
    act(() => ref.current.setOwn(' Pal '));
    expect(ref.current.canAsk).toBe(true);
    await call(() => ref.current.ask());
    expect(proposeWord).toHaveBeenCalledWith('L1', { relationship: 'Other', customLabel: 'Pal' }, 't');
    expect(ref.current.waiting).toBe('Pal');
    expect(onProposed).toHaveBeenCalledWith(target, 'Pal');
  });

  it('a refused ask shows the failure and does not wait', async () => {
    proposeWord.mockRejectedValue(new Error('x'));
    const { ref } = mount(useChangeWord, { target, accessToken: 't', pending: null });
    act(() => ref.current.setChoice('else'));
    act(() => ref.current.setOwn('Pal'));
    await call(() => ref.current.ask());
    expect(ref.current.failed).toBe(true);
    expect(ref.current.waiting).toBeNull();
  });
});

describe('useRemovePerson', () => {
  it('Are you sure steps, then the wrong-person done line', async () => {
    const onRemove = jest.fn().mockResolvedValue(null);
    const { ref } = mount(useRemovePerson, { visible: true, name: 'Samir Nasser', onRemove });
    expect(ref.current.step).toBe('why');
    act(() => ref.current.setStep('sure'));
    await call(() => ref.current.send('wrong_person'));
    expect(onRemove).toHaveBeenCalledWith('wrong_person');
    expect(ref.current.step).toBe('done');
    expect(ref.current.doneLine).toMatch(/.+/);
  });

  it('ending names the other connection when one remains, and a refusal stays on the step', async () => {
    const onRemove = jest.fn().mockResolvedValueOnce({ stillConnected: 'friend' }).mockRejectedValueOnce(new Error('x'));
    const { ref } = mount(useRemovePerson, { visible: true, name: 'Samir Nasser', onRemove });
    await call(() => ref.current.send('ended'));
    expect(ref.current.doneLine).toContain('friend');
    const again = mount(useRemovePerson, { visible: true, name: 'Samir', onRemove });
    await call(() => again.ref.current.send('ended'));
    expect(again.ref.current.failed).toBe(true);
    expect(again.ref.current.step).toBe('why');
  });
});

describe('useBlockPerson and useBlockAction', () => {
  it('Block is held until the reminder check answers', async () => {
    let answer;
    const checkInvitation = () => new Promise((r) => { answer = r; });
    const { ref } = mount(useBlockPerson, { visible: true, startAt: 'confirm', checkInvitation, busy: false });
    expect(ref.current.canConfirm).toBe(false);
    await call(async () => { answer(true); });
    expect(ref.current.canConfirm).toBe(true);
    expect(ref.current.reminder).toBe(true);
  });

  it('the menu step opens on a row and a failed check still allows Block with no reminder', async () => {
    const { ref } = mount(useBlockPerson, { visible: true, startAt: 'menu', checkInvitation: () => Promise.reject(new Error('x')) });
    expect(ref.current.step).toBe('menu');
    await call(async () => ref.current.setStep('confirm'));
    expect(ref.current.canConfirm).toBe(true);
    expect(ref.current.reminder).toBe(false);
  });

  it('blocking drops the saved tree copy, then closes and tells the screen', async () => {
    block.mockResolvedValue(undefined);
    const onClose = jest.fn(); const onBlocked = jest.fn();
    const target = { userId: 'u1', name: 'Pat' };
    const { ref } = mount(useBlockAction, { target, accessToken: 't', onClose, onBlocked });
    await call(() => ref.current.confirm());
    expect(block).toHaveBeenCalledWith('u1', 't');
    expect(clearFamilyTreeCache).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(onBlocked).toHaveBeenCalledWith(target);
  });

  it('a refused block says so and neither closes nor reports', async () => {
    block.mockRejectedValue(new Error('x'));
    const onClose = jest.fn(); const onBlocked = jest.fn();
    const { ref } = mount(useBlockAction, { target: { userId: 'u1' }, accessToken: 't', onClose, onBlocked });
    await call(() => ref.current.confirm());
    expect(ref.current.failed).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    expect(onBlocked).not.toHaveBeenCalled();
  });
});

describe('labelFor', () => {
  it('is exported with the same wording', () => {
    expect(labelFor('viewDetails')).toBe('View details');
    expect(labelFor('showFamily', { name: 'Salma Haddad' })).toBe("Show Salma's family");
    expect(labelFor('nothing')).toBe('');
  });
});
