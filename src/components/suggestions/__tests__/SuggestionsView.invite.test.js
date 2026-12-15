/** 039 T048 -- Invite buttons at the foot of Suggestions (also when off) and too_many_waiting on Yes. */
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const R = require('react'); const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...r }) => R.createElement(View, r, children) };
});
jest.mock('../../../services/SuggestionsService', () => ({ getSuggestions: jest.fn(), later: jest.fn(), dismiss: jest.fn(), accept: jest.fn() }));
jest.mock('../../../services/RequestsService', () => ({
  getSummary: jest.fn(), getWaiting: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(), dismissNote: jest.fn(),
  sendFamily: jest.fn(), sendFriend: jest.fn(), createLink: jest.fn(),
}));
// 053 T010: WaitingForYou (rendered inside this view) also reads the Hub's own memory-request
// questions -- not this test's concern, kept empty and settled.
jest.mock('../../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
}));

import React from 'react';
import { Text, Share } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import SuggestionsView from '../SuggestionsView';
import { getSuggestions, accept } from '../../../services/SuggestionsService';
import { getSummary, createLink } from '../../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const YUSUF = { userId: 'u-yusuf', displayName: 'Yusuf Haddad', avatarUrl: null, kind: 'family', relationship: 'sibling', via: null, reasons: [] };
const settle = async () => { for (let i = 0; i < 6; i += 1) { await act(async () => {}); } };
const texts = (t) => t.root.findAllByType(Text).map((n) => [].concat(n.props.children).flat(3).filter((c) => typeof c === 'string').join(''));
const has = (t, id) => t.root.findAllByProps({ testID: id }).length > 0;
async function mount(props = {}) {
  let t;
  await act(async () => { t = renderer.create(<SuggestionsView accessToken="tok" {...props} />); });
  await settle();
  return t;
}

beforeEach(() => {
  getSummary.mockResolvedValue({ waitingCount: 0, newest: [], confirmedNotes: [] });
  getSuggestions.mockResolvedValue({ off: false, suggestions: [YUSUF] });
  accept.mockReset();
});

describe('Invite buttons (FR-026c)', () => {
  it('both are at the foot when suggestions are on', async () => {
    const t = await mount();
    expect(texts(t)).toEqual(expect.arrayContaining(['Invite family', 'Invite a friend']));
  });
  it('both are there when suggestions are off, with offContent', async () => {
    getSuggestions.mockResolvedValue({ off: true });
    const t = await mount({ offContent: <Text>coming soon</Text> });
    expect(texts(t)).toEqual(expect.arrayContaining(['coming soon', 'Invite family', 'Invite a friend']));
  });
  it('tapping Invite family opens the sheet; Invite a friend opens the friend one', async () => {
    const t = await mount();
    await act(async () => t.root.findByProps({ testID: 'invite-family-button' }).props.onPress());
    expect(texts(t)).toContain('Already on FootPrint? Add by email or FootPrint ID');
    expect(texts(t)).toContain('This person is my:');
    await act(async () => t.root.findByProps({ testID: 'add-someone-cancel' }).props.onPress());
    await act(async () => t.root.findByProps({ testID: 'invite-friend-button' }).props.onPress());
    expect(texts(t)).not.toContain('This person is my:');
  });
});

describe('too_many_waiting on a suggestion Yes', () => {
  it('shows the same line from requestsWording and the card stays', async () => {
    accept.mockRejectedValue(Object.assign(new Error('x'), { status: 409, code: 'too_many_waiting' }));
    const t = await mount();
    const card = t.root.findAll((n) => n.props.suggestion && typeof n.props.onYes === 'function')[0];
    await act(async () => card.props.onYes(YUSUF));
    await act(async () => t.root.findByProps({ testID: 'send-request-kind-friend' }).props.onPress());
    await act(async () => t.root.findByProps({ testID: 'send-request-send' }).props.onPress());
    await settle();
    expect(has(t, 'send-request-sheet')).toBe(true);
    expect(texts(t)).toContain('You have 50 requests waiting. Please wait for some to be answered, then try again.');
    expect(texts(t)).toContain('Yusuf Haddad');
  });
});

describe('Send invitation (T053)', () => {
  it('opens the link mode for the kind of the button, then the share list', async () => {
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    createLink.mockResolvedValue({ code: 'c', url: 'https://x/invite/c', expiresAt: 'e' });
    const t = await mount();
    await act(async () => t.root.findByProps({ testID: 'invite-friend-button' }).props.onPress());
    await act(async () => t.root.findByProps({ testID: 'add-someone-send-invitation' }).props.onPress());
    expect(texts(t)).toContain('Friend category (optional):');
    await act(async () => { t.root.findByProps({ testID: 'invite-link-skip' }).props.onPress(); await Promise.resolve(); await Promise.resolve(); });
    expect(createLink).toHaveBeenCalledWith({ kind: 'friend' }, 'tok');
    expect(shareSpy).toHaveBeenCalled();
    shareSpy.mockRestore();
  });
});
