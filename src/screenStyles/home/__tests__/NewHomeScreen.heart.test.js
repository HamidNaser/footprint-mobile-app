/**
 * 086 T015 (carried, Phase 3 checkpoint through the screen; FR-008, research R1): a heart on a card
 * in the mounted New Home reaches the timeline's update.
 *
 * The whole screen is real: `NewHomeScreen`, `useHomeBook`, `useHomeTimeline`, `ForYouList`, the
 * real `JournalEntryCard` and `useMemoryEngagement`. Only the services under them are mocked
 * (connections, calendar, reactions), plus the hooks this chain does not pass through (events,
 * waiting count, answered note).
 */
jest.setTimeout(30000);

jest.mock('expo-video', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    VideoView: (props) => ReactLib.createElement(View, props, props.children),
    useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })),
  };
});
jest.mock('react-native-maps', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Stub = (props) => ReactLib.createElement(View, props, props.children);
  return { __esModule: true, default: Stub, Marker: Stub, Callout: Stub, Polyline: Stub, PROVIDER_GOOGLE: 'google' };
});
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
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon, MaterialCommunityIcons: Icon };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    multiRemove: jest.fn(async () => undefined),
    getAllKeys: jest.fn(async () => []),
  },
}));

// The real card's own services (as ForYouList.test.js mocks them).
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../../components/media/AudioPlayer', () => ({ AudioPlayer: () => null }));
jest.mock('../../../services/LookService', () => {
  const svc = {
    getCachedLookSync: jest.fn(() => ({ journalType: null, backgroundId: null, font: null, textSize: null, textColour: null })),
    addListener: jest.fn(() => () => {}),
  };
  return { LookService: svc, default: svc };
});
jest.mock('../../../theme/fonts', () => ({ isFontAvailable: jest.fn(() => true), useFontsReady: () => 0 }));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
jest.mock('../../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOnline: () => true, addListener: () => () => {} },
}));
jest.mock('../../../components/journal/ReactionPicker', () => ({
  ReactionPicker: () => null, getReactionByKey: () => null, default: () => null,
}));
jest.mock('../../../components/journal/FullScreenMediaViewer', () => {
  const Viewer = () => null;
  return { __esModule: true, FullScreenMediaViewer: Viewer, default: Viewer };
});
jest.mock('../../../services/DatabaseService', () => ({
  DatabaseService: { getEntryByLocalId: jest.fn(async () => null), getEntryByServerId: jest.fn(async () => null) },
}));
jest.mock('../../../services/CaptureDraftStore', () => ({
  __esModule: true,
  default: { load: jest.fn(async () => null), discard: jest.fn(async () => {}) },
  DraftSlot: { EDIT: 'edit', NEW: 'new' },
}));

// The APIs this chain goes through.
jest.mock('../../../api/CommentsApi', () => ({
  __esModule: true,
  CommentsApi: { getComments: jest.fn(async () => []), addComment: jest.fn() },
}));
jest.mock('../../../api/ReactionsApi', () => ({
  __esModule: true,
  ReactionsApi: { likeEntry: jest.fn(async () => ({})), unlikeEntry: jest.fn(async () => ({})) },
}));
jest.mock('../../../services/JournalCalendarService', () => ({ getCalendar: jest.fn(), getPeriod: jest.fn() }));
jest.mock('../../../services/HomeService', () => ({
  getConnections: jest.fn(),
  getFavourites: jest.fn(async () => []),
  subscribeFavourites: jest.fn(() => () => {}),
}));
jest.mock('../../../api/AuthorSummaryApi', () => ({ getAuthorSummaries: jest.fn(() => new Promise(() => {})) }));
// T020: the To write badge's list read (useStoryBacklog) is not this file's subject.
jest.mock('../../../api/StoryBacklogApi', () => ({
  getStoryBacklog: jest.fn(() => Promise.resolve({ places: [], skipped: [], count: 0 })),
  skipStory: jest.fn(),
  unskipStory: jest.fn(),
}));

// Hooks the heart does not pass through.
jest.mock('../../../hooks/useHomeEvents', () => {
  const retry = () => {};
  const result = { events: [], status: 'ready', days: [], retry };
  return { useHomeEvents: () => result };
});
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: () => null }));
jest.mock('../../../hooks/useAnsweredMemoryNote', () => {
  const result = { item: null, close: () => {} };
  return { useAnsweredMemoryNote: () => result };
});
jest.mock('../../../components/Avatar', () => {
  const Avatar = () => null;
  return Avatar;
});
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', name: 'Nadia Sample', avatarUrl: null }, accessToken: 'tok' }),
}));
jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  return {
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
    useFocusEffect: (effect) => { ReactForMock.useEffect(() => effect(), [effect]); },
  };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';

import NewHomeScreen from '../NewHomeScreen';
import { LookProvider } from '../../../theme/LookProvider';
import { ReactionsApi } from '../../../api/ReactionsApi';
import { getCalendar, getPeriod } from '../../../services/JournalCalendarService';
import { getConnections } from '../../../services/HomeService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const RECENT = '2026-12-20';
const HOUR = 3600 * 1000;
const mem = (serverId, date, likes) => ({
  serverId,
  localId: serverId,
  userId: 'rana',
  author: { name: 'Rana Sample', avatarUrl: null },
  date,
  datePrecision: 'day',
  createdAt: Date.now() - HOUR,
  visibility: 'family',
  syncStatus: 'synced',
  contentBlocks: [{ type: 'text', content: `Memory ${serverId}` }],
  likeSummary: { likes, likedByMe: false },
  responsesCount: 0,
});

const textOf = (n) => [].concat(n.props.children).flat(5).filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const flush = () => act(async () => {
  for (let i = 0; i < 10; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.resolve();
  }
});

let tree;
afterEach(() => { act(() => tree?.unmount()); tree = null; });

it('a heart on a card in the mounted New Home updates that memory through the timeline', async () => {
  getConnections.mockResolvedValue({ self: 'me', family: ['rana'], friends: [], past: [] });
  const entries = [mem('s1', RECENT, 1), mem('s2', '2026-01-10', 4)];
  getCalendar.mockResolvedValue({ days: [{ date: RECENT, count: 1 }, { date: '2026-01-10', count: 1 }] });
  getPeriod.mockImplementation(async (_t, { precision }) => (precision === 'month' ? entries : []));

  const navigation = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) };
  await act(async () => {
    tree = renderer.create(<LookProvider initialLook="white"><NewHomeScreen navigation={navigation} /></LookProvider>);
  });
  await flush();
  await flush();
  await flush();

  /** The card for a memory: the outermost instance given that entry and the heart handler. */
  const cardFor = (id) => tree.root.findAll((n) => typeof n.type !== 'string'
    && n.props.entry?.serverId === id && typeof n.props.onHeart === 'function')[0];
  expect(getCalendar).toHaveBeenCalled();
  expect(cardFor('s1')).toBeTruthy();
  expect(cardFor('s2')).toBeTruthy();

  const heart = cardFor('s2').findAll((n) => n.type === TouchableOpacity
    && n.findAllByType(Text).some((t) => textOf(t) === 'heart-outline'))[0];
  await act(async () => { heart.props.onPress(); });
  await flush();

  expect(ReactionsApi.likeEntry).toHaveBeenCalledTimes(1);
  expect(ReactionsApi.likeEntry).toHaveBeenCalledWith('s2');
  expect(cardFor('s2').props.likeSummary).toEqual({ likes: 5, likedByMe: true });
  expect(cardFor('s1').props.likeSummary).toEqual({ likes: 1, likedByMe: false });
});
