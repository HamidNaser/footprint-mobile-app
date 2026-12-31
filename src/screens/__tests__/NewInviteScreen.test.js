// 088 T012: NewInviteScreen (shared by New Family and New Friends). White and Dark.
import React from 'react';
import { Modal, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

let mockLook = 'white';
const mockCover = '#0066ad';
jest.mock('../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../services/busyRegistry', () => ({ useBusyWhile: jest.fn() }));
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useFocusEffect: jest.fn() }));
jest.mock('../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
jest.mock('../../components/Avatar', () => () => null);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/RequestsService', () => ({ sendFamily: jest.fn(), sendFriend: jest.fn(), createLink: jest.fn() }));
jest.mock('../../components/requests/invitationShare', () => ({
  ...jest.requireActual('../../components/requests/invitationShare'),
  shareInvitation: jest.fn(),
}));

const { useAuth } = require('../../context/AuthContext');
const { useBusyWhile } = require('../../services/busyRegistry');
const { sendFamily, sendFriend, createLink } = require('../../services/RequestsService');
const { shareInvitation } = require('../../components/requests/invitationShare');
const NewInviteScreen = require('../NewInviteScreen').default;

global.IS_REACT_ACT_ENVIRONMENT = true;
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const has = (root, id) => root.findAllByProps({ testID: id }).length > 0;
const press = (root, id) => act(() => { byId(root, id).props.onPress(); });
const type = (root, id, value) => act(() => { byId(root, id).props.onChangeText(value); });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

let tree;
let navigation;
const mount = (params = { kind: 'family' }) => {
  navigation = { push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() };
  act(() => { tree = renderer.create(<NewInviteScreen navigation={navigation} route={{ name: 'NewInvite', params }} />); });
  return tree.root;
};

describe.each(['white', 'dark'])('NewInviteScreen (%s)', (look) => {
  beforeEach(() => {
    mockLook = look;
    jest.clearAllMocks();
    useAuth.mockReturnValue({ accessToken: 'tok', user: { id: 'me', firstName: 'Sam', lastName: 'Q' } });
    sendFamily.mockResolvedValue({ invitation: { url: 'https://x/i/1' } });
    sendFriend.mockResolvedValue({});
    createLink.mockResolvedValue({ url: 'https://x/l/1' });
    shareInvitation.mockResolvedValue(undefined);
  });
  afterEach(() => { act(() => tree.unmount()); });

  describe('step 1 (form)', () => {
    it('family: title, wide button, or, bold heading, fields, buttons; no Modal', () => {
      const root = mount({ kind: 'family' });
      const t = texts(root);
      expect(t).toEqual(expect.arrayContaining([
        'Invite family', 'Send invitation', 'or', ' Add them by email or ID.', 'Email or ID', 'This person is my:', 'Cancel', 'Send request',
      ]));
      const heading = root.findAllByType(Text).find((n) => textOf(n) === ' Add them by email or ID.');
      expect(heading.props.children[0].props.children).toBe('Already on Aqrava?');
      expect(heading.props.children[0].props.style.fontWeight).toBe('700');
      expect(t.join('|')).not.toMatch(/FootPrint/);
      expect(root.findAllByType(Modal)).toHaveLength(0);
    });

    it('Back and Cancel pop; Send invitation pushes the same route with step link', () => {
      const root = mount({ kind: 'family' });
      act(() => { root.findByProps({ accessibilityLabel: 'Back' }).props.onPress(); });
      press(root, 'new-invite-cancel');
      expect(navigation.goBack).toHaveBeenCalledTimes(2);
      press(root, 'new-invite-send-invitation');
      expect(navigation.push).toHaveBeenCalledWith('NewInvite', { kind: 'family', step: 'link' });
    });

    it('friend: title Invite a friend, no This person is my', () => {
      const root = mount({ kind: 'friend' });
      expect(texts(root)).toContain('Invite a friend');
      expect(texts(root)).not.toContain('This person is my:');
      expect(has(root, 'new-invite-word')).toBe(false);
    });

    it('enable rule: blank off; email on; an ID needs a word; Something else needs its word', () => {
      const root = mount();
      const disabled = () => !!byId(root, 'new-invite-send').props.disabled;
      expect(disabled()).toBe(true);
      type(root, 'new-invite-identifier', 'a@b.co');
      expect(disabled()).toBe(false);
      type(root, 'new-invite-identifier', 'FP-123');
      expect(disabled()).toBe(true);
      press(root, 'new-invite-word');
      press(root, 'new-invite-word-Parent');
      expect(disabled()).toBe(false);
      press(root, 'new-invite-word');
      press(root, 'new-invite-word-else');
      expect(disabled()).toBe(true);
      type(root, 'new-invite-own-word', 'Mentor');
      expect(disabled()).toBe(false);
    });

    it('the word list opens inside the page and closes on a choice', () => {
      const root = mount();
      expect(has(root, 'new-invite-word-Parent')).toBe(false);
      press(root, 'new-invite-word');
      expect(has(root, 'new-invite-word-Parent')).toBe(true);
      expect(has(root, 'new-invite-word-skip')).toBe(true);
      press(root, 'new-invite-word-Parent');
      expect(has(root, 'new-invite-word-Parent')).toBe(false);
      expect(root.findAllByType(Modal)).toHaveLength(0);
    });

    it('sends family with the word, shows the sent text with an invitation and Done', async () => {
      const root = mount();
      type(root, 'new-invite-identifier', ' a@b.co ');
      press(root, 'new-invite-word');
      press(root, 'new-invite-word-Parent');
      press(root, 'new-invite-send');
      await flush();
      expect(sendFamily).toHaveBeenCalledWith({ relatedUserIdentifier: 'a@b.co', relationship: 'Parent' }, 'tok');
      expect(texts(root)).toContain("Request sent. If they aren't on FootPrint yet, send them your invitation.");
      press(root, 'new-invite-sent-invitation');
      expect(shareInvitation).toHaveBeenCalledWith(expect.anything(), 'https://x/i/1');
      press(root, 'new-invite-done');
      expect(navigation.popToTop).toHaveBeenCalled();
    });

    it('sends an own word as Other with a custom label', async () => {
      const root = mount();
      type(root, 'new-invite-identifier', 'FP-1');
      press(root, 'new-invite-word');
      press(root, 'new-invite-word-else');
      type(root, 'new-invite-own-word', 'Mentor');
      press(root, 'new-invite-send');
      await flush();
      expect(sendFamily).toHaveBeenCalledWith({ relatedUserIdentifier: 'FP-1', relationship: 'Other', customLabel: 'Mentor' }, 'tok');
    });

    it('friend sends the identifier alone and says Request sent.', async () => {
      const root = mount({ kind: 'friend' });
      type(root, 'new-invite-identifier', 'FP-9');
      press(root, 'new-invite-send');
      await flush();
      expect(sendFriend).toHaveBeenCalledWith({ friendIdentifier: 'FP-9' }, 'tok');
      expect(texts(root)).toContain('Request sent.');
      expect(has(root, 'new-invite-sent-invitation')).toBe(false);
    });

    it('Skip in the word list sends no word', async () => {
      const root = mount();
      type(root, 'new-invite-identifier', 'a@b.co');
      press(root, 'new-invite-word');
      press(root, 'new-invite-word-Parent');
      press(root, 'new-invite-word');
      press(root, 'new-invite-word-skip');
      press(root, 'new-invite-send');
      await flush();
      expect(sendFamily).toHaveBeenCalledWith({ relatedUserIdentifier: 'a@b.co' }, 'tok');
    });

    it('the select says whether its list is open', () => {
      const root = mount();
      expect(byId(root, 'new-invite-word').props.accessibilityState.expanded).toBe(false);
      press(root, 'new-invite-word');
      expect(byId(root, 'new-invite-word').props.accessibilityState.expanded).toBe(true);
    });

    it('shows Sending… while the request is out', async () => {
      let release;
      sendFamily.mockReturnValue(new Promise((r) => { release = r; }));
      const root = mount();
      type(root, 'new-invite-identifier', 'a@b.co');
      press(root, 'new-invite-send');
      expect(texts(root)).toContain('Sending\u2026');
      expect(!!byId(root, 'new-invite-send').props.disabled).toBe(true);
      await act(async () => { release({}); });
    });

    it('an error shows today\'s line and keeps the typed text', async () => {
      sendFamily.mockRejectedValue({ code: 'self' });
      const root = mount();
      type(root, 'new-invite-identifier', 'a@b.co');
      press(root, 'new-invite-send');
      await flush();
      expect(texts(root)).toContain("You can't send a request to yourself.");
      expect(byId(root, 'new-invite-identifier').props.value).toBe('a@b.co');
    });

    it('holds the automatic refresh while text is typed', () => {
      const root = mount();
      expect(useBusyWhile).toHaveBeenLastCalledWith(false, 'typing');
      type(root, 'new-invite-identifier', 'a');
      expect(useBusyWhile).toHaveBeenLastCalledWith(true, 'typing');
    });
  });

  describe('step 2 (link)', () => {
    it('family: terms, optional label, Skip, Send invitation, list with Something else', () => {
      const root = mount({ kind: 'family', step: 'link' });
      expect(texts(root)).toEqual(expect.arrayContaining([
        'Invite family', 'It works once and lasts 7 days. You confirm who opened it before you are connected.',
        'This person is my (optional):', 'Skip', 'Send invitation',
      ]));
      expect(has(root, 'new-invite-identifier')).toBe(false);
      press(root, 'new-invite-link-choice');
      expect(has(root, 'new-invite-link-word-else')).toBe(true);
      expect(root.findAllByType(Modal)).toHaveLength(0);
      press(root, 'new-invite-link-word-else');
      expect(!!byId(root, 'new-invite-link-send').props.disabled).toBe(true);
      type(root, 'new-invite-link-own-word', 'Mentor');
      expect(!!byId(root, 'new-invite-link-send').props.disabled).toBe(false);
    });

    it('Back pops', () => {
      const root = mount({ kind: 'family', step: 'link' });
      act(() => { root.findByProps({ accessibilityLabel: 'Back' }).props.onPress(); });
      expect(navigation.goBack).toHaveBeenCalled();
    });

    it('Send invitation makes the link with the word, shares it, then popToTop', async () => {
      const root = mount({ kind: 'family', step: 'link' });
      press(root, 'new-invite-link-choice');
      press(root, 'new-invite-link-word-Parent');
      press(root, 'new-invite-link-send');
      await flush();
      expect(createLink).toHaveBeenCalledWith({ kind: 'family', relationship: 'Parent' }, 'tok');
      expect(shareInvitation).toHaveBeenCalledWith(expect.anything(), 'https://x/l/1');
      expect(navigation.popToTop).toHaveBeenCalledTimes(1);
    });

    it('Skip makes a link with no word', async () => {
      const root = mount({ kind: 'family', step: 'link' });
      press(root, 'new-invite-link-skip');
      await flush();
      expect(createLink).toHaveBeenCalledWith({ kind: 'family' }, 'tok');
      expect(navigation.popToTop).toHaveBeenCalled();
    });

    it('a dismissed share sheet still ends on popToTop', async () => {
      shareInvitation.mockRejectedValue(new Error('dismissed'));
      const root = mount({ kind: 'family', step: 'link' });
      press(root, 'new-invite-link-skip');
      await flush();
      expect(navigation.popToTop).toHaveBeenCalled();
    });

    it('a link failure shows today\'s line, shares nothing and stays', async () => {
      createLink.mockRejectedValue({ code: 'too_many_waiting' });
      const root = mount({ kind: 'family', step: 'link' });
      press(root, 'new-invite-link-skip');
      await flush();
      expect(has(root, 'new-invite-link-failed')).toBe(true);
      expect(shareInvitation).not.toHaveBeenCalled();
      expect(navigation.popToTop).not.toHaveBeenCalled();
    });

    it('friend: category label and choices, no own word, sends the category', async () => {
      const root = mount({ kind: 'friend', step: 'link' });
      expect(texts(root)).toContain('Friend category (optional):');
      expect(texts(root)).not.toContain('This person is my (optional):');
      press(root, 'new-invite-link-choice');
      expect(has(root, 'new-invite-link-word-else')).toBe(false);
      press(root, 'new-invite-link-category-Close');
      press(root, 'new-invite-link-send');
      await flush();
      expect(createLink).toHaveBeenCalledWith({ kind: 'friend', category: 'Close' }, 'tok');
    });

    it('holds the refresh while an own word is typed', () => {
      const root = mount({ kind: 'family', step: 'link' });
      press(root, 'new-invite-link-choice');
      press(root, 'new-invite-link-word-else');
      type(root, 'new-invite-link-own-word', 'M');
      expect(useBusyWhile).toHaveBeenLastCalledWith(true, 'typing');
    });
  });
});
