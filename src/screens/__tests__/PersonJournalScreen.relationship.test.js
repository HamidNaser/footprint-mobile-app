/**
 * 065 T029 (FR-013, US4) -- "Set relationship" on a person opened from Everyone.
 *
 * Shown only for the viewer's own confirmed link whose word is not set; it uses the app's own
 * propose call and word chooser (`ChangeWordSheet`). After sending, the screen says it was sent
 * for the other person to confirm and nothing moves; that survives a reload because the link
 * carries its waiting proposal. A failed send says so and keeps the button.
 */
jest.setTimeout(30000);

jest.mock('expo-video', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { VideoView: (props) => ReactLib.createElement(View, props, props.children), useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })) };
});
jest.mock('react-native-maps', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Stub = (props) => ReactLib.createElement(View, props, props.children);
  return { __esModule: true, default: Stub, Marker: Stub, Callout: Stub, Polyline: Stub, PROVIDER_GOOGLE: 'google' };
});
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
  useMicrophonePermissions: () => [{ granted: true }, jest.fn()],
}));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  MediaTypeOptions: { All: 'All', Images: 'Images', Videos: 'Videos' },
}));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getAssetInfoAsync: jest.fn(async () => ({})),
  getAssetsAsync: jest.fn(async () => ({ assets: [] })),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined),
    multiRemove: jest.fn(async () => undefined), getAllKeys: jest.fn(async () => []),
  },
}));
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('../../components/journal/JournalEntryCard', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Card = () => ReactLib.createElement(View, null);
  return { __esModule: true, JournalEntryCard: Card, default: Card, isOwnMemory: () => false };
});
jest.mock('../../services/JournalCalendarService', () => ({
  getCalendar: jest.fn(async () => ({ days: [], months: [], years: [] })),
  getPeriod: jest.fn(async () => []),
  getDay: jest.fn(async () => []),
}));
jest.mock('../../services/SocialService', () => ({
  getUserEntries: jest.fn(async () => []),
  adaptEntry: (entry) => entry,
  authFetch: jest.fn(),
}));
jest.mock('../../services/RequestsService', () => ({
  proposeWord: jest.fn(),
  withdrawProposal: jest.fn(),
}));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me' }, accessToken: 'token-1' }),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

import PersonJournalScreen from '../PersonJournalScreen';
import { proposeWord } from '../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const ROUTE = {
  person: { id: 'u-amal', name: 'Amal Haddad', avatar: null },
  isGroup: false,
  userId: 'u-amal',
  relationship: null,
  relationshipNotSet: true,
  notInTree: false,
  linkId: 'link-1',
  canSetRelationship: true,
};

let trees = [];
const settle = async (times = 6) => { for (let i = 0; i < times; i += 1) { await act(async () => {}); } };
const mount = async (params, navigation = {}) => {
  let tree;
  const nav = { goBack: jest.fn(), navigate: jest.fn(), setParams: jest.fn(), ...navigation };
  await act(async () => {
    tree = renderer.create(<PersonJournalScreen route={{ params }} navigation={nav} />);
  });
  await settle();
  trees.push(tree);
  return { tree, nav };
};
afterEach(() => { trees.forEach((t) => act(() => t.unmount())); trees = []; jest.clearAllMocks(); });
beforeEach(() => { proposeWord.mockResolvedValue({}); });

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const allText = (tree) => tree.root.findAllByType(Text).map(textOf).join(' | ');
const has = (tree, id) => tree.root.findAllByProps({ testID: id }).length > 0;
const tap = async (tree, id) => {
  const node = tree.root.findAllByProps({ testID: id }).find((n) => typeof n.props.onPress === 'function');
  await act(async () => { node.props.onPress(); });
  await settle();
};
const sendSibling = async (tree) => {
  await tap(tree, 'set-relationship-button');
  await tap(tree, 'change-word-option-Sibling');
  await tap(tree, 'change-word-ask');
};

describe('who is offered "Set relationship"', () => {
  it('shows it for the viewer\'s own link whose word is not set', async () => {
    const { tree } = await mount(ROUTE);
    expect(has(tree, 'set-relationship-button')).toBe(true);
  });

  it('never shows it for a person whose word is set', async () => {
    const { tree } = await mount({ ...ROUTE, relationship: 'Sibling', relationshipNotSet: false, canSetRelationship: false });
    expect(has(tree, 'set-relationship-button')).toBe(false);
  });

  it('never shows it on a tree box with no link', async () => {
    const { tree } = await mount({ ...ROUTE, linkId: null, relationshipNotSet: false, canSetRelationship: false });
    expect(has(tree, 'set-relationship-button')).toBe(false);
  });

  it('never shows it when the route allows it but carries no link id', async () => {
    const { tree } = await mount({ ...ROUTE, linkId: null });
    expect(has(tree, 'set-relationship-button')).toBe(false);
  });

  it('never shows it on someone else\'s family (no flag, no link)', async () => {
    const { tree } = await mount({ person: ROUTE.person, isGroup: false, userId: 'u-amal' });
    expect(has(tree, 'set-relationship-button')).toBe(false);
  });
});

describe('setting the word', () => {
  it('sends the chosen word on the link, says it was sent to be confirmed, and moves nothing', async () => {
    const { tree, nav } = await mount(ROUTE);
    await sendSibling(tree);

    expect(proposeWord).toHaveBeenCalledWith('link-1', { relationship: 'Sibling' }, 'token-1');
    expect(allText(tree)).toMatch(/Waiting for Amal to confirm/);
    expect(has(tree, 'set-relationship-button')).toBe(false);
    expect(allText(tree)).toContain('Relationship not set');
    expect(nav.setParams).toHaveBeenCalledWith({ proposedWord: 'sibling' });
  });

  it('"Something else" is sent with its label, and needs one', async () => {
    const { tree } = await mount(ROUTE);
    await tap(tree, 'set-relationship-button');
    await tap(tree, 'change-word-option-else');
    const ask = tree.root.findByProps({ testID: 'change-word-ask' });
    expect(ask.props.disabled).toBe(true);
    await act(async () => { tree.root.findByProps({ testID: 'change-word-own' }).props.onChangeText('godfather'); });
    await tap(tree, 'change-word-ask');

    expect(proposeWord).toHaveBeenCalledWith('link-1', { relationship: 'Other', customLabel: 'godfather' }, 'token-1');
    expect(allText(tree)).toMatch(/Waiting for Amal to confirm/);
  });

  it('says so and keeps the button when sending fails', async () => {
    proposeWord.mockRejectedValue(new Error('boom'));
    const { tree, nav } = await mount(ROUTE);
    await sendSibling(tree);

    expect(has(tree, 'change-word-failed')).toBe(true);
    await tap(tree, 'change-word-cancel');
    expect(has(tree, 'set-relationship-button')).toBe(true);
    expect(allText(tree)).not.toMatch(/Waiting for/);
    expect(nav.setParams).not.toHaveBeenCalled();
  });

  it('still says "sent" when the person is opened again with the waiting word the link carries', async () => {
    const { tree } = await mount({ ...ROUTE, proposedWord: 'sibling' });

    expect(allText(tree)).toMatch(/Waiting for Amal to confirm/);
    expect(has(tree, 'set-relationship-button')).toBe(false);
  });
});
