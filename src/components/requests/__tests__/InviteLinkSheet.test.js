/** 039 T053 -- the link mode of Send invitation: the optional word, then createLink and the share list (FR-005a, FR-006). */
jest.mock('react-native-safe-area-context', () => {
  const R = require('react'); const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...r }) => R.createElement(View, r, children) };
});
jest.mock('../../../services/RequestsService', () => ({ createLink: jest.fn() }));

import React from 'react';
import { Text, Share } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import InviteLinkSheet from '../InviteLinkSheet';
import { createLink } from '../../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (t) => t.root.findAllByType(Text).map(textOf);
const byId = (t, id) => t.root.findByProps({ testID: id });
const has = (t, id) => t.root.findAllByProps({ testID: id }).length > 0;
const press = async (t, id) => { await act(async () => { byId(t, id).props.onPress(); await Promise.resolve(); await Promise.resolve(); }); };

const LINK = { code: '2HT-8WZ-4LN', url: 'https://x/invite/2HT-8WZ-4LN', expiresAt: 'e' };
let onClose; let shareSpy;
async function mount(props = {}) {
  let t;
  await act(async () => {
    t = renderer.create(<InviteLinkSheet visible kind="family" accessToken="tok" senderName="Lina Haddad" onClose={onClose} {...props} />);
  });
  return t;
}
beforeEach(() => {
  createLink.mockReset(); createLink.mockResolvedValue(LINK);
  onClose = jest.fn();
  shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
});
afterEach(() => shareSpy.mockRestore());

describe('family', () => {
  it('asks "This person is my (optional)" with a Skip', async () => {
    const t = await mount();
    expect(texts(t)).toEqual(expect.arrayContaining(['Invite family', 'This person is my (optional):', 'Skip']));
  });
  it('Skip makes a link with no word and opens the share list with the message', async () => {
    const t = await mount();
    await press(t, 'invite-link-skip');
    expect(createLink).toHaveBeenCalledWith({ kind: 'family' }, 'tok');
    expect(shareSpy).toHaveBeenCalledWith({ message: 'Lina Haddad invited you to FootPrint. Join here: https://x/invite/2HT-8WZ-4LN' });
    expect(onClose).toHaveBeenCalled();
  });
  it('a chosen word travels with the link', async () => {
    const t = await mount();
    await press(t, 'invite-link-word-Cousin');
    await press(t, 'invite-link-send');
    expect(createLink).toHaveBeenCalledWith({ kind: 'family', relationship: 'Cousin' }, 'tok');
    expect(shareSpy).toHaveBeenCalled();
  });
  it('Something else takes the person\'s own word', async () => {
    const t = await mount();
    await press(t, 'invite-link-word-else');
    await act(async () => byId(t, 'invite-link-own-word').props.onChangeText('godmother'));
    await press(t, 'invite-link-send');
    expect(createLink).toHaveBeenCalledWith({ kind: 'family', relationship: 'Other', customLabel: 'godmother' }, 'tok');
  });
  it('a refused link says so and shares nothing', async () => {
    createLink.mockRejectedValue(Object.assign(new Error('x'), { status: 409, code: 'too_many_waiting' }));
    const t = await mount();
    await press(t, 'invite-link-skip');
    expect(shareSpy).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(texts(t)).toContain('You have 50 requests waiting. Please wait for some to be answered, then try again.');
  });
});

describe('friend', () => {
  it('offers the friend category (optional) and no family word', async () => {
    const t = await mount({ kind: 'friend' });
    expect(texts(t)).toEqual(expect.arrayContaining(['Invite a friend', 'Friend category (optional):', 'Skip']));
    expect(has(t, 'invite-link-word-Cousin')).toBe(false);
  });
  it('a chosen category travels with the link', async () => {
    const t = await mount({ kind: 'friend' });
    await press(t, 'invite-link-category-Work');
    await press(t, 'invite-link-send');
    expect(createLink).toHaveBeenCalledWith({ kind: 'friend', category: 'Work' }, 'tok');
  });
  it('Skip makes a link with no category', async () => {
    const t = await mount({ kind: 'friend' });
    await press(t, 'invite-link-skip');
    expect(createLink).toHaveBeenCalledWith({ kind: 'friend' }, 'tok');
  });
});

it('renders nothing when not visible', async () => {
  const t = await mount({ visible: false });
  expect(t.toJSON()).toBeNull();
});
