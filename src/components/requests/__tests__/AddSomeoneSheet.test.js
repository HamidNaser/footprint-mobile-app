/** 039 T048 -- the phone invite sheet (FR-001, FR-005b, FR-026c, US6). */
jest.mock('react-native-safe-area-context', () => {
  const R = require('react'); const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...r }) => R.createElement(View, r, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../services/RequestsService', () => ({ sendFamily: jest.fn(), sendFriend: jest.fn() }));

import React from 'react';
import { Text, Share } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import AddSomeoneSheet from '../AddSomeoneSheet';
import { sendFamily, sendFriend } from '../../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (t) => t.root.findAllByType(Text).map(textOf);
const byId = (t, id) => t.root.findByProps({ testID: id });
const has = (t, id) => t.root.findAllByProps({ testID: id }).length > 0;
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

async function mount(props = {}) {
  let t;
  await act(async () => {
    t = renderer.create(<AddSomeoneSheet visible kind="family" accessToken="tok" senderName="Lina Haddad" onClose={jest.fn()} onSendInvitation={jest.fn()} {...props} />);
  });
  return t;
}
const type = (t, v) => act(() => byId(t, 'add-someone-identifier').props.onChangeText(v));
const pressId = async (t, id) => { await act(async () => byId(t, id).props.onPress()); await flush(); };
const failure = (status, code) => Object.assign(new Error('x'), { status, code });

let shareSpy;
beforeEach(() => { sendFamily.mockReset(); sendFriend.mockReset(); shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' }); });
afterEach(() => shareSpy.mockRestore());

describe('AddSomeoneSheet content and order', () => {
  it('family: titled Invite family; Send invitation first, then the heading, then the form', async () => {
    const t = await mount();
    const all = texts(t);
    expect(all).toContain('Invite family');
    const order = ['Send invitation', 'Already on FootPrint? Add by email or FootPrint ID', 'This person is my:', 'Send request'];
    const idx = order.map((s) => all.indexOf(s));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });
  it('friend: titled Invite a friend, and no word', async () => {
    const t = await mount({ kind: 'friend' });
    expect(texts(t)).toContain('Invite a friend');
    expect(texts(t)).not.toContain('This person is my:');
    expect(has(t, 'add-someone-word')).toBe(false);
  });
  it('renders Send invitation as the primary control and calls the T053 handler', async () => {
    const onSendInvitation = jest.fn();
    const t = await mount({ onSendInvitation });
    await pressId(t, 'add-someone-send-invitation');
    expect(onSendInvitation).toHaveBeenCalledWith('family');
  });
  it('has no name search', async () => {
    const t = await mount();
    expect(texts(t).join('|')).not.toMatch(/search/i);
  });
});

describe('sending', () => {
  it('Send request is disabled until an identifier is typed', async () => {
    const t = await mount({ kind: 'friend' });
    expect(byId(t, 'add-someone-send').props.disabled).toBe(true);
  });

  it('an email send: no word needed; shows Request sent with the invitation line and control', async () => {
    sendFamily.mockResolvedValue({ status: 'sent', invitation: { url: 'u', code: 'c', expiresAt: 'e' } });
    const onSendInvitation = jest.fn();
    const t = await mount({ onSendInvitation });
    await type(t, ' dana.m@example.com ');
    await pressId(t, 'add-someone-send');
    expect(sendFamily).toHaveBeenCalledWith({ relatedUserIdentifier: 'dana.m@example.com' }, 'tok');
    expect(texts(t)).toContain("Request sent. If they aren't on FootPrint yet, send them your invitation.");
    await pressId(t, 'add-someone-sent-invitation');
    // T053: the answer already carries the link -- share it, do not make a second one.
    expect(shareSpy).toHaveBeenCalledWith({ message: 'Lina Haddad invited you to FootPrint. Join here: u' });
    expect(onSendInvitation).not.toHaveBeenCalled();
  });

  it('an email send whose answer has no invitation falls back to the link mode', async () => {
    sendFamily.mockResolvedValue({ status: 'sent' });
    const onSendInvitation = jest.fn();
    const t = await mount({ onSendInvitation });
    await type(t, 'dana.m@example.com');
    await pressId(t, 'add-someone-send');
    await pressId(t, 'add-someone-sent-invitation');
    expect(shareSpy).not.toHaveBeenCalled();
    expect(onSendInvitation).toHaveBeenCalledWith('family');
  });

  it('an email send with a chosen word sends it', async () => {
    sendFamily.mockResolvedValue({ status: 'sent' });
    const t = await mount();
    await type(t, 'a@b.co');
    await pressId(t, 'add-someone-word');
    await pressId(t, 'add-someone-word-Cousin');
    await pressId(t, 'add-someone-send');
    expect(sendFamily).toHaveBeenCalledWith({ relatedUserIdentifier: 'a@b.co', relationship: 'Cousin' }, 'tok');
  });

  it('an own word travels as Other with the custom label', async () => {
    sendFamily.mockResolvedValue({ status: 'sent' });
    const t = await mount();
    await type(t, 'a@b.co');
    await pressId(t, 'add-someone-word');
    await pressId(t, 'add-someone-word-else');
    await act(async () => byId(t, 'add-someone-own-word').props.onChangeText('grandmother'));
    await pressId(t, 'add-someone-send');
    expect(sendFamily).toHaveBeenCalledWith({ relatedUserIdentifier: 'a@b.co', relationship: 'Other', customLabel: 'grandmother' }, 'tok');
  });

  it('a FootPrint ID send needs a word, and answers Request sent. with no invitation', async () => {
    sendFamily.mockResolvedValue({ status: 'sent' });
    const t = await mount();
    await type(t, 'FP-8841');
    expect(byId(t, 'add-someone-send').props.disabled).toBe(true);
    await pressId(t, 'add-someone-word');
    await pressId(t, 'add-someone-word-Sibling');
    expect(byId(t, 'add-someone-send').props.disabled).toBe(false);
    await pressId(t, 'add-someone-send');
    expect(sendFamily).toHaveBeenCalledWith({ relatedUserIdentifier: 'FP-8841', relationship: 'Sibling' }, 'tok');
    expect(texts(t)).toContain('Request sent.');
    expect(has(t, 'add-someone-sent-invitation')).toBe(false);
    expect(texts(t).join('|')).not.toMatch(/invitation/i);
  });

  it('a friend send posts friendIdentifier and needs no word', async () => {
    sendFriend.mockResolvedValue({ status: 'sent' });
    const t = await mount({ kind: 'friend' });
    await type(t, 'FP-1');
    await pressId(t, 'add-someone-send');
    expect(sendFriend).toHaveBeenCalledWith({ friendIdentifier: 'FP-1' }, 'tok');
    expect(texts(t)).toContain('Request sent.');
  });
});

describe('errors', () => {
  it.each([
    ['self', "You can't send a request to yourself."],
    ['too_many_waiting', 'You have 50 requests waiting. Please wait for some to be answered, then try again.'],
    ['already_connected', "You're already connected."],
    ['too_many_requests', "You've sent a lot of requests. Please wait a little, then try again."],
  ])('%s shows its line and keeps the form', async (code, line) => {
    sendFriend.mockRejectedValue(failure(400, code));
    const t = await mount({ kind: 'friend' });
    await type(t, 'FP-1');
    await pressId(t, 'add-someone-send');
    expect(texts(t)).toContain(line);
    expect(has(t, 'add-someone-send')).toBe(true);
  });
  it('any other failure says try again', async () => {
    sendFriend.mockRejectedValue(failure(503, 'relationships_unavailable'));
    const t = await mount({ kind: 'friend' });
    await type(t, 'FP-1');
    await pressId(t, 'add-someone-send');
    expect(texts(t)).toContain("Couldn't send the request \u2014 try again");
  });
});
