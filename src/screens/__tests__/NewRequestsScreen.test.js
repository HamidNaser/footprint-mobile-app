// 088 T011: NewRequestsScreen (shared by New Family and New Friends). White and Dark.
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
jest.mock('../../hooks/useRequestsLists', () => ({ useRequestsLists: jest.fn() }));

const { useAuth } = require('../../context/AuthContext');
const { useRequestsLists } = require('../../hooks/useRequestsLists');
const NewRequestsScreen = require('../NewRequestsScreen').default;

global.IS_REACT_ACT_ENVIRONMENT = true;
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const has = (root, id) => root.findAllByProps({ testID: id }).length > 0;
const press = (root, id) => act(() => { byId(root, id).props.onPress(); });

const FROM = { userId: 'u1', name: 'Lina Haddad' };
const REQ = { id: 'r1', type: 'request', kind: 'family', from: FROM, theirWord: 'Parent' };
const FRIEND = { id: 'r3', type: 'request', kind: 'friend', from: { userId: 'u2', name: 'Rami Saleh' } };
const MEM = { id: 'm1', requestedBy: { name: 'Sarah Nasser' }, placeName: 'Lenexa' };
const SUG = { id: 's1', status: 'pending', boxName: 'Dad', suggestedBy: { name: 'Zed' } };
const SENT = { id: 'x1', type: 'request', kind: 'family' };
const ANSWERED = { id: 'q1', status: 'fulfilled', answerEntryId: 'e9', requestedTo: { name: 'Mona' } };
const DECLINED = { id: 'd1', type: 'request', kind: 'family', from: FROM, declinedAt: '2026-01-01T00:00:00Z' };

const base = () => ({
  items: [REQ, FRIEND], cards: [REQ, FRIEND], failed: false, load: jest.fn(),
  sent: [], sentFailed: false, loadSent: jest.fn(), sentNotice: null, setSentNotice: jest.fn(),
  declined: [], declinedFailed: false, loadDeclined: jest.fn(),
  busyId: null, failedId: null, wordRequiredId: null, agreeNotes: [],
  hub: { status: 'ready', pending: [], notNow: [], pendingCount: 0, refresh: jest.fn(), sayNotNow: jest.fn() },
  sentMemory: { status: 'ready', items: [], refresh: jest.fn() },
  suggestions: { status: 'ready', toAnswer: [], sent: [], refresh: jest.fn() },
  suggestionsToAnswer: [], suggestionsSent: [], suggestionBusy: null, suggestionNotes: {},
  counts: { forYou: 2, sent: 0, declined: 0 },
  answer: jest.fn(), answerSuggestion: jest.fn(), doWithdraw: jest.fn(), doSendAgain: jest.fn(),
  doAcceptLater: jest.fn(), doRemove: jest.fn(), blockProps: () => ({}), setItems: jest.fn(), setDeclined: jest.fn(),
});

let tree;
let navigation;
const mount = (lists = {}, params = { returnTab: 'Family' }) => {
  useRequestsLists.mockReturnValue({ ...base(), ...lists });
  navigation = { navigate: jest.fn(), goBack: jest.fn() };
  act(() => { tree = renderer.create(<NewRequestsScreen navigation={navigation} route={{ params }} />); });
  return tree.root;
};

describe.each(['white', 'dark'])('NewRequestsScreen (%s)', (look) => {
  beforeEach(() => {
    mockLook = look;
    useAuth.mockReturnValue({ accessToken: 'tok', user: { id: 'me', firstName: 'A', lastName: 'B' } });
  });
  afterEach(() => { act(() => tree.unmount()); });

  it('title Requests with Back that goes back, tabs with counts, intro, no Modal', () => {
    const root = mount({ counts: { forYou: 3, sent: 1, declined: 0 } });
    const t = texts(root);
    expect(t).toContain('Requests');
    expect(t).toEqual(expect.arrayContaining(['Waiting for you (3)', 'Sent by you (1)', 'Declined (0)']));
    expect(t).toContain('People who asked you. Only you see this. Nobody is told if you decline.');
    act(() => { root.findByProps({ accessibilityLabel: 'Back' }).props.onPress(); });
    expect(navigation.goBack).toHaveBeenCalled();
    expect(root.findAllByType(Modal)).toHaveLength(0);
    // 096-Q1 (answer B): only New Events and New Timeline draw the paler tab line.
    expect(root.findByType(require('../../screenStyles/frame/UnderlineTabs').UnderlineTabs).props.paleLine).toBeFalsy();
  });

  it('an unloaded Sent or Declined count shows no number', () => {
    const root = mount({ counts: { forYou: 0, sent: null, declined: null } });
    expect(texts(root)).toEqual(expect.arrayContaining(['Sent by you', 'Declined']));
  });

  it('Waiting: family and friend requests, then Questions for you, then suggestions', () => {
    const root = mount({
      hub: { ...base().hub, pending: [MEM], pendingCount: 1 },
      suggestionsToAnswer: [SUG],
    });
    expect(has(root, 'request-card-r1')).toBe(true);
    expect(has(root, 'request-card-r3')).toBe(true);
    const order = ['request-card-r1', 'request-card-r3', 'heading-row', 'memory-question-card-m1', 'box-suggestion-card-s1'];
    const all = root.findAll((n) => typeof n.type === 'string' && order.includes(n.props.testID)).map((n) => n.props.testID);
    expect(all).toEqual(order);
    expect(texts(root)).toContain('Questions for you');
  });

  it('Waiting: no heading without memory questions; empty text', () => {
    const root = mount({ items: [], cards: [], counts: { forYou: 0, sent: 0, declined: 0 } });
    expect(has(root, 'heading-row')).toBe(false);
    expect(texts(root)).toContain('Nothing is waiting for you.');
  });

  it('Waiting: failed list shows Try again that reloads', () => {
    const load = jest.fn();
    const root = mount({ items: null, cards: [], failed: true, load });
    expect(texts(root)).toContain("Couldn't load your requests \u2014 try again");
    press(root, 'requests-retry');
    expect(load).toHaveBeenCalled();
  });

  it('loading shows no cards and no empty text', () => {
    const root = mount({ items: null, cards: [] });
    expect(has(root, 'request-card-r1')).toBe(false);
    expect(texts(root)).not.toContain('Nothing is waiting for you.');
  });

  it('Answer opens PlaceMemory', () => {
    const root = mount({ hub: { ...base().hub, pending: [MEM], pendingCount: 1 } });
    press(root, 'memory-question-answer-m1');
    expect(navigation.navigate).toHaveBeenCalledWith('PlaceMemory', expect.any(Object));
  });

  it('Sent: intro, requests, your questions, your suggestions; Open goes to Journal with returnTo', () => {
    const root = mount({
      sent: [SENT], sentMemory: { ...base().sentMemory, items: [ANSWERED] }, suggestionsSent: [{ id: 's2', status: 'pending' }],
      counts: { forYou: 2, sent: 3, declined: 0 },
    });
    press(root, 'underline-tab-sent');
    expect(texts(root)).toContain('Waiting for an answer. Email addresses are not kept.');
    const order = ['sent-row-x1', 'sent-memory-row-q1', 'sent-suggestion-row-s2'];
    expect(root.findAll((n) => typeof n.type === 'string' && order.includes(n.props.testID)).map((n) => n.props.testID)).toEqual(order);
    const now = jest.spyOn(Date, 'now').mockReturnValue(123);
    press(root, 'sent-memory-open-q1');
    now.mockRestore();
    expect(navigation.navigate).toHaveBeenCalledWith('Journal', { openMemory: { entryId: 'e9', returnTo: 'Family', requestedAt: 123 } });
  });

  it('Open uses the Friends returnTab when given', () => {
    const root = mount({ sent: [], sentMemory: { ...base().sentMemory, items: [ANSWERED] } }, { returnTab: 'Friends' });
    press(root, 'underline-tab-sent');
    press(root, 'sent-memory-open-q1');
    expect(navigation.navigate.mock.calls[0][1].openMemory.returnTo).toBe('Friends');
  });

  it('Sent: Withdraw, empty text, failed retry', () => {
    const doWithdraw = jest.fn();
    let root = mount({ sent: [SENT], doWithdraw });
    press(root, 'underline-tab-sent');
    press(root, 'sent-withdraw-x1');
    expect(doWithdraw).toHaveBeenCalledWith(SENT);
    act(() => tree.unmount());
    root = mount();
    press(root, 'underline-tab-sent');
    expect(texts(root)).toContain('Nothing sent yet.');
    act(() => tree.unmount());
    const loadSent = jest.fn();
    root = mount({ sent: null, sentFailed: true, loadSent });
    press(root, 'underline-tab-sent');
    press(root, 'requests-retry');
    expect(loadSent).toHaveBeenCalled();
  });

  it('Declined: intro, 37-day line, declined cards and Not now questions', () => {
    const root = mount({
      declined: [DECLINED], hub: { ...base().hub, notNow: [MEM] }, counts: { forYou: 2, sent: 0, declined: 2 },
    });
    press(root, 'underline-tab-declined');
    const t = texts(root);
    expect(t).toContain("Requests you said no to. The person wasn't told. You can still accept.");
    expect(t).toContain('A request sent to your email address leaves this list 37 days after it was sent.');
    expect(has(root, 'request-card-d1')).toBe(true);
    expect(has(root, 'memory-question-notnow-label-m1')).toBe(true);
    expect(t).toEqual(expect.arrayContaining(['Accept', 'Remove']));
  });

  it('Declined: empty text', () => {
    const root = mount();
    press(root, 'underline-tab-declined');
    expect(texts(root)).toContain('Nothing declined.');
  });

  it('keeps the chosen tab while the page stays mounted', () => {
    const root = mount();
    press(root, 'underline-tab-declined');
    act(() => { useRequestsLists.mockReturnValue({ ...base(), counts: { forYou: 5, sent: 0, declined: 0 } }); tree.update(<NewRequestsScreen navigation={navigation} route={{ params: { returnTab: 'Family' } }} />); });
    expect(root.findByProps({ testID: 'underline-tab-declined' }).props.accessibilityState.selected).toBe(true);
  });
});
