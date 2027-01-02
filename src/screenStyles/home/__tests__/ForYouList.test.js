/**
 * 086 T009 (FR-005 to FR-008, FR-014, FR-033, FR-034, FR-036; US1 scenarios 2 and 5; research
 * R4, R5): the New Home's For You list.
 *
 * One `ViewportFlatList` with `useViewableKeys`: "Coming up", memories newest first and past
 * events. Each memory is today's Home card (`onEdit` = `useOpenMemoryEdit`, `relationLabel`,
 * visibility, scroll) with T006's options (`onHeart`, `onComment`, `likeSummary`, `timeText`),
 * drawn since 110 T004 as the Journal's premium card (`journalLook`, no `newLook`, no frame
 * `Card`); the unfinished-edit line from the edit draft slot (R5);
 * photos, videos and the gallery button open `FullScreenMediaViewer` (R4). Older history on
 * `onEndReached` with a small spinner, "Couldn't load older memories" with Try again; a spinner
 * while first loading; "Couldn't load events" with Try again above the memories; today's
 * 50-people note. No date bar, chips, faces or story card.
 *
 * The last block is the whole chain as the screen wires it: the real `useHomeTimeline`, the real
 * card and comment box, `useMemoryEngagement` on the timeline's `update`.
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

// The real card's own services (as JournalEntryCard.newLook.test.js mocks them).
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
jest.mock('../../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOnline: () => true, addListener: () => () => {} },
}));
jest.mock('../../../components/journal/ReactionPicker', () => ({
  ReactionPicker: () => null, getReactionByKey: () => null, default: () => null,
}));

jest.mock('../../../api/CommentsApi', () => ({
  __esModule: true,
  CommentsApi: { getComments: jest.fn(), addComment: jest.fn(), editComment: jest.fn(), deleteComment: jest.fn() },
}));
jest.mock('../../../api/ReactionsApi', () => ({
  __esModule: true,
  ReactionsApi: { likeEntry: jest.fn(async () => ({})), unlikeEntry: jest.fn(async () => ({})) },
}));
jest.mock('../../../services/JournalCalendarService', () => ({ getCalendar: jest.fn(), getPeriod: jest.fn() }));

jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', name: 'Nadia Sample', avatarUrl: null }, accessToken: 'tok' }),
}));
jest.mock('../../../services/DatabaseService', () => ({
  DatabaseService: { getEntryByLocalId: jest.fn(async () => null), getEntryByServerId: jest.fn(async () => null) },
}));
jest.mock('../../../services/CaptureDraftStore', () => ({
  __esModule: true,
  default: { load: jest.fn(async () => null), discard: jest.fn(async () => {}) },
  DraftSlot: { EDIT: 'edit', NEW: 'new' },
}));

/** The viewer as a probe: its props are what the test reads. */
jest.mock('../../../components/journal/FullScreenMediaViewer', () => {
  const Viewer = () => null;
  Viewer.displayName = 'FullScreenMediaViewerProbe';
  return { __esModule: true, FullScreenMediaViewer: Viewer, default: Viewer };
});

/** The card as a probe, or the real card when `mockRealCard` is set (the whole-chain tests). */
let mockRealCard = false;
jest.mock('../../../components/journal/JournalEntryCard', () => {
  const actual = jest.requireActual('../../../components/journal/JournalEntryCard');
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Card = (props) => (mockRealCard
    ? ReactLib.createElement(actual.JournalEntryCard, props)
    : ReactLib.createElement(View, { testID: `card-${props.entry.serverId}` }));
  Card.displayName = 'JournalEntryCardProbe';
  return { ...actual, __esModule: true, JournalEntryCard: Card, default: Card };
});

/** `useFocusEffect` runs on mount; `__refocus()` runs every focused effect again. */
const mockNav = { navigate: jest.fn() };
jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  const focused = new Map();
  return {
    useNavigation: () => mockNav,
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => {
        focused.set(effect, effect());
        return () => {
          const cleanup = focused.get(effect);
          focused.delete(effect);
          if (typeof cleanup === 'function') cleanup();
        };
      }, [effect]);
    },
    __refocus: () => {
      focused.forEach((cleanup, effect) => {
        if (typeof cleanup === 'function') cleanup();
        focused.set(effect, effect());
      });
    },
  };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { ActivityIndicator, FlatList, Text, TextInput, TouchableOpacity } from 'react-native';
import { __refocus } from '@react-navigation/native';

import { ForYouList } from '../ForYouList';
import ForYouListDefault from '../ForYouList';
import { useHomeTimeline } from '../useHomeTimeline';
import { ComingUp } from '../ComingUp';
import { Card } from '../../frame/Card';
import { JournalEntryCard } from '../../../components/journal/JournalEntryCard';
import { FullScreenMediaViewer } from '../../../components/journal/FullScreenMediaViewer';
import { ViewportFlatList } from '../../../components/media/ViewportLists';
import { EngagementSection } from '../../../components/journal/EngagementSection';
import HomeEventLine from '../../../components/home/HomeEventLine';
import { JournalDateBar } from '../../../components/journal/JournalDateBar';
import { CalendarSheet } from '../../../components/journal/CalendarSheet';
import { FacesRow } from '../../../components/journal/FacesRow';
import HomeChips from '../../../components/home/HomeChips';
import StoryCard from '../../../components/home/StoryCard';
import { LookProvider } from '../../../theme/LookProvider';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import CaptureDraftStore from '../../../services/CaptureDraftStore';
import { DatabaseService } from '../../../services/DatabaseService';
import { CommentsApi } from '../../../api/CommentsApi';
import { ReactionsApi } from '../../../api/ReactionsApi';
import { getCalendar, getPeriod } from '../../../services/JournalCalendarService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const TODAY = '2026-12-28';
const HOUR = 3600 * 1000;

const photo = (id) => ({ id, type: 'photo', url: `https://img/${id}.jpg` });
const video = (id) => ({ id, type: 'video', url: `https://vid/${id}.mp4` });

/** A memory as `getPeriod` adapts it: `localId` and `serverId` are both the server's id. */
const mem = (serverId, date, extra = {}) => ({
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
  likeSummary: { likes: 0, likedByMe: false },
  responsesCount: 0,
  ...extra,
});
const ev = (id, date) => ({ id, title: `Event ${id}`, date, guests: [], tab: 'my' });

const timelineWith = (overrides = {}) => ({
  status: 'ready',
  entries: [],
  error: null,
  hasOlder: false,
  loadingOlder: false,
  olderFailed: false,
  loadOlder: jest.fn(),
  retry: jest.fn(),
  refresh: jest.fn(),
  update: jest.fn(),
  ...overrides,
});

const relationOf = (userId) => (userId === 'me' ? 'Me' : 'Family');

const flush = () => act(async () => {
  for (let i = 0; i < 10; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.resolve();
  }
});

let tree;
async function draw(props = {}) {
  const all = {
    timeline: timelineWith(),
    events: [],
    eventsFailed: false,
    onRetryEvents: jest.fn(),
    relationOf,
    navigation: mockNav,
    today: TODAY,
    ...props,
  };
  await act(async () => {
    tree = renderer.create(<LookProvider initialLook="white"><ForYouList {...all} /></LookProvider>);
  });
  await flush();
  return all;
}
async function redraw(props) {
  await act(async () => {
    tree.update(<LookProvider initialLook="white"><ForYouList {...props} /></LookProvider>);
  });
  await flush();
}

afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  mockRealCard = false;
  jest.clearAllMocks();
});

const textOf = (n) => [].concat(n.props.children).flat(5)
  .filter((x) => typeof x === 'string' || typeof x === 'number').join('');
const texts = () => tree.root.findAllByType(Text).map(textOf);
const cards = () => tree.root.findAll((n) => n.type === JournalEntryCard);
const cardFor = (serverId) => cards().find((n) => n.props.entry.serverId === serverId);
const viewer = () => tree.root.findByType(FullScreenMediaViewer);
const list = () => tree.root.findByType(ViewportFlatList);
const pressByText = async (words, scope = tree.root) => {
  const target = scope.findAll((n) => (n.type === TouchableOpacity || n.props.accessibilityRole === 'button')
    && typeof n.props.onPress === 'function'
    && n.findAllByType(Text).some((t) => textOf(t) === words))[0];
  await act(async () => { target.props.onPress(); });
  await flush();
};

describe('ForYouList: the list', () => {
  it('is the default export too', () => {
    expect(ForYouListDefault).toBe(ForYouList);
  });

  it('is one ViewportFlatList keyed by row, telling each card whether it is on screen', async () => {
    const a = mem('s1', TODAY);
    const b = mem('s2', '2026-12-20');
    await draw({ timeline: timelineWith({ entries: [a, b] }) });
    expect(tree.root.findAllByType(ViewportFlatList)).toHaveLength(1);
    const flat = list();
    expect(flat.props.keyExtractor({ key: 'memory-s1' })).toBe('memory-s1');
    expect(typeof flat.props.onViewableItemsChanged).toBe('function');
    // Before the list reports anything every card counts as visible.
    expect(cardFor('s1').props.isVisible).toBe(true);
    expect(cardFor('s2').props.isVisible).toBe(true);
    await act(async () => {
      tree.root.findByType(FlatList).props.onViewableItemsChanged({
        viewableItems: [{ key: 'memory-s2', index: 1, item: { type: 'memory', key: 'memory-s2', memory: b } }],
        changed: [],
      });
    });
    expect(cardFor('s1').props.isVisible).toBe(false);
    expect(cardFor('s2').props.isVisible).toBe(true);
  });

  it('draws Coming up, the memories newest first and a past event after its own day', async () => {
    const events = [ev('up', '2027-01-05'), ev('past', '2026-12-20')];
    const entries = [mem('s1', TODAY), mem('s2', '2026-12-20'), mem('s3', '2026-11-02')];
    await draw({ timeline: timelineWith({ entries }), events });
    const data = list().props.data;
    expect(data.map((r) => r.key)).toEqual(['coming-up', 'memory-s1', 'memory-s2', 'event-past', 'memory-s3']);
    expect(tree.root.findAllByType(ComingUp)).toHaveLength(1);
    expect(cards().map((c) => c.props.entry.serverId)).toEqual(['s1', 's2', 's3']);
    const lines = tree.root.findAll((n) => n.type === HomeEventLine.type && n.props.event !== undefined);
    expect(lines.map((l) => l.props.event.id)).toEqual(['up', 'past']);
  });

  // 110 T004 (FR-002): updated drawing case -- was "wraps each memory and each past event in the
  // frame Card". The premium card draws its own surface, so a memory sits in no frame Card; a past
  // event keeps its own.
  it('draws each memory in no frame Card, and keeps each past event in its own frame Card', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY)] }), events: [ev('past', '2026-01-01')] });
    /** The nearest frame Card above a node (its host View sits between). */
    const frameCardAbove = (node) => {
      let at = node.parent;
      while (at && at.type !== Card) at = at.parent;
      return at;
    };
    expect(frameCardAbove(cardFor('s1'))).toBeNull();
    const past = tree.root.findAll((n) => n.type === HomeEventLine.type && n.props.event?.id === 'past')[0];
    expect(frameCardAbove(past)).toBeTruthy();
    expect(frameCardAbove(past).props.tone).toBe('panel');
    expect(frameCardAbove(past).findAll((n) => n.type === JournalEntryCard)).toHaveLength(0);
  });

  // 110 T011 (FR-017): a past event row has 14 corners and 12 below it.
  it('gives a past event row 14 corners and 12 below it', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY)] }), events: [ev('past', '2026-01-01')] });
    const past = tree.root.findAll((n) => n.type === HomeEventLine.type && n.props.event?.id === 'past')[0];
    let at = past.parent;
    while (at && at.type !== Card) at = at.parent;
    expect(at.props.radius).toBe(14);
    const style = [].concat(at.props.style).flat().reduce((x, y) => ({ ...x, ...y }), {});
    expect(style.marginBottom).toBe(12);
  });

  // 110 T004 (FR-001, R1): the card gets the Journal's premium look, as NewJournalScreen builds it.
  it('gives each card journalLook { colours, kindColours } from the frame colours, and no newLook', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY), mem('s2', '2026-12-20')] }) });
    const colours = screenStyleColours('white');
    const c1 = cardFor('s1');
    expect(c1.props.journalLook).toEqual({ colours, kindColours: colours.kinds });
    expect('newLook' in c1.props).toBe(false);
    // One memoised object for every card.
    expect(cardFor('s2').props.journalLook).toBe(c1.props.journalLook);
  });

  // 110 T004 (FR-002): side margin 12 and 12 between the rows.
  it('lays the list out 12 from each side, with the premium card drawing 12 between cards', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY)] }), events: [ev('past', '2026-01-01')] });
    const flatStyle = (st) => (Array.isArray(st) ? st.reduce((a, x) => ({ ...a, ...flatStyle(x) }), {}) : (st || {}));
    expect(flatStyle(list().props.contentContainerStyle).paddingHorizontal).toBe(12);
    const past = tree.root.findAll((n) => n.type === HomeEventLine.type && n.props.event?.id === 'past')[0];
    let at = past.parent;
    while (at && at.type !== Card) at = at.parent;
    expect(flatStyle(at.props.style).marginBottom).toBe(12);
  });

  // 110 T004 (FR-010): every Home prop still reaches the card.
  it('hands every Home prop to the card', async () => {
    const own = mem('s1', TODAY, { userId: 'me', author: undefined });
    await draw({ timeline: timelineWith({ entries: [own] }) });
    const c = cardFor('s1');
    expect(c.props.relationLabel).toBe('Me');
    expect(c.props.timeText).toBe('1h ago');
    expect(c.props.likeSummary).toEqual({ likes: 0, likedByMe: false });
    expect(c.props.hasUnfinishedEdit).toBe(false);
    expect(c.props.isVisible).toBe(true);
    [
      'onContinueEdit', 'onEdit', 'onHeart', 'onComment', 'onCommentDeleted', 'onPhotoPress',
      'onVideoPress', 'onGalleryPress', 'onRequestScrollTo',
    ].forEach((name) => expect(typeof c.props[name]).toBe('function'));
    expect(c.props.onContinueEdit).toBe(c.props.onEdit);
  });

  it('gives each card Home\'s props and the T006 options', async () => {
    const own = mem('s1', TODAY, { userId: 'me', author: undefined });
    const theirs = mem('s2', '2026-12-25', { likeSummary: { likes: 3, likedByMe: true } });
    const old = mem('s3', '2025-08-14');
    await draw({ timeline: timelineWith({ entries: [own, theirs, old] }) });
    const c1 = cardFor('s1');
    const c2 = cardFor('s2');
    expect(c1.props.currentUserId).toBe('me');
    expect(c1.props.user).toEqual({ name: 'Nadia Sample', avatarUrl: null });
    expect(c2.props.user).toEqual({ name: 'Rana Sample', avatarUrl: null });
    expect(c1.props.relationLabel).toBe('Me');
    expect(c2.props.relationLabel).toBe('Family');
    // 110 T004: updated line -- was `newLook` true; the card now gets the premium journalLook.
    expect(c1.props.journalLook).toBeTruthy();
    expect('newLook' in c1.props).toBe(false);
    expect(typeof c1.props.onEdit).toBe('function');
    expect(c2.props.onEdit).toBe(c1.props.onEdit);
    expect(typeof c1.props.onRequestScrollTo).toBe('function');
    expect(typeof c1.props.onHeart).toBe('function');
    expect(typeof c1.props.onComment).toBe('function');
    expect(c2.props.likeSummary).toEqual({ likes: 3, likedByMe: true });
    // FR-009: today's memory the time since saving; otherwise its own date.
    expect(c1.props.timeText).toBe('1h ago');
    expect(c2.props.timeText).toBe('Dec 25');
    expect(cardFor('s3').props.timeText).toBe('Aug 14, 2025');
  });

  it('reads a month-only memory\'s date as its month', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('m', '2025-08-01', { datePrecision: 'month' })] }) });
    expect(cardFor('m').props.timeText).toBe('Aug 2025');
  });

  it('opens the edit of the reader\'s own memory through useOpenMemoryEdit', async () => {
    const own = mem('s1', TODAY, { userId: 'me' });
    DatabaseService.getEntryByLocalId.mockResolvedValueOnce(null);
    DatabaseService.getEntryByServerId.mockResolvedValueOnce({ localId: 'device-1', serverId: 's1' });
    await draw({ timeline: timelineWith({ entries: [own] }) });
    await act(async () => { await cardFor('s1').props.onEdit(own); });
    expect(mockNav.navigate).toHaveBeenCalledWith('Capture', { mode: 'edit', entryLocalId: 'device-1' });
  });

  it('scrolls a pressed pin\'s piece into view at the card\'s own row', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY), mem('s2', '2026-12-20')] }) });
    const flat = tree.root.findByType(FlatList).instance;
    const scrollToIndex = jest.spyOn(flat, 'scrollToIndex').mockImplementation(() => {});
    act(() => { cardFor('s2').props.onRequestScrollTo(40); });
    expect(scrollToIndex).toHaveBeenCalledWith({ index: 1, viewOffset: -40, animated: true });
    expect(typeof list().props.onScrollToIndexFailed).toBe('function');
  });

  it('has no date bar, calendar, chips, faces or story card', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY)] }) });
    [JournalDateBar, CalendarSheet, FacesRow, HomeChips, StoryCard].forEach((type) => {
      expect(tree.root.findAll((n) => n.type === type)).toHaveLength(0);
    });
  });
});

describe('ForYouList: the unfinished-edit line (research R5)', () => {
  it('marks the one memory whose edit is unsaved, matched through its local row', async () => {
    CaptureDraftStore.load.mockResolvedValue({ id: 'edit', entryLocalId: 'device-2', pieces: [] });
    DatabaseService.getEntryByLocalId.mockImplementation(async (id) => (id === 'device-2' ? { localId: 'device-2', serverId: 's2' } : null));
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY, { userId: 'me' }), mem('s2', TODAY, { userId: 'me' })] }) });
    expect(CaptureDraftStore.load).toHaveBeenCalledWith('edit');
    expect(cardFor('s1').props.hasUnfinishedEdit).toBe(false);
    expect(cardFor('s2').props.hasUnfinishedEdit).toBe(true);
    expect(cardFor('s2').props.onContinueEdit).toBe(cardFor('s2').props.onEdit);
  });

  it('reads the slot again on every focus, so a saved or discarded edit drops the line', async () => {
    CaptureDraftStore.load.mockResolvedValue({ id: 'edit', entryLocalId: 'device-2', pieces: [] });
    DatabaseService.getEntryByLocalId.mockResolvedValue({ localId: 'device-2', serverId: 's2' });
    await draw({ timeline: timelineWith({ entries: [mem('s2', TODAY, { userId: 'me' })] }) });
    expect(cardFor('s2').props.hasUnfinishedEdit).toBe(true);
    CaptureDraftStore.load.mockResolvedValue(null);
    await act(async () => { __refocus(); });
    await flush();
    expect(cardFor('s2').props.hasUnfinishedEdit).toBe(false);
  });

  it('shows no line when there is no unsaved edit, or the slot cannot be read', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    CaptureDraftStore.load.mockRejectedValueOnce(new Error('disk'));
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY, { userId: 'me' })] }) });
    expect(cardFor('s1').props.hasUnfinishedEdit).toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('ForYouList: photos and videos open full screen (US1-5, research R4)', () => {
  const p1 = photo('p1');
  const p2 = photo('p2');
  const p3 = photo('p3');
  const v1 = video('v1');
  const withMedia = (serverId, userId, blocks) => mem(serverId, TODAY, { userId, contentBlocks: blocks });

  it('is closed until something is tapped', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY)] }) });
    expect(viewer().props.visible).toBe(false);
  });

  it('opens a tapped photo at its place', async () => {
    const entry = withMedia('s1', 'rana', [{ type: 'photos', media: [p1, p2] }]);
    await draw({ timeline: timelineWith({ entries: [entry] }) });
    act(() => { cardFor('s1').props.onPhotoPress([p1, p2], 1); });
    expect(viewer().props).toEqual(expect.objectContaining({
      visible: true, media: [p1, p2], initialIndex: 1, mediaType: 'photo',
    }));
    act(() => { viewer().props.onClose(); });
    expect(viewer().props.visible).toBe(false);
  });

  it('opens a video with isOwn only on the reader\'s own memory', async () => {
    const mine = withMedia('s1', 'me', [{ type: 'video', media: [v1] }]);
    const theirs = withMedia('s2', 'rana', [{ type: 'video', media: [v1] }]);
    await draw({ timeline: timelineWith({ entries: [mine, theirs] }) });
    act(() => { cardFor('s1').props.onVideoPress([v1], 0); });
    expect(viewer().props).toEqual(expect.objectContaining({ visible: true, media: [v1], mediaType: 'video', isOwn: true }));
    act(() => { viewer().props.onClose(); });
    act(() => { cardFor('s2').props.onVideoPress([v1], 0); });
    expect(viewer().props).toEqual(expect.objectContaining({ visible: true, mediaType: 'video', isOwn: false }));
  });

  it('opens the gallery button at the first photo of the whole memory', async () => {
    const entry = withMedia('s1', 'rana', [
      { type: 'video', media: [v1] },
      { type: 'photos', media: [p1, p2] },
      { type: 'text', content: 'between' },
      { type: 'photos', media: [p3] },
    ]);
    await draw({ timeline: timelineWith({ entries: [entry] }) });
    act(() => { cardFor('s1').props.onGalleryPress(entry); });
    expect(viewer().props).toEqual(expect.objectContaining({
      visible: true, media: [p1, p2, p3], initialIndex: 0, mediaType: 'photo',
    }));
  });

  it('opens the gallery button of a memory with only videos at its first video', async () => {
    const entry = withMedia('s1', 'me', [{ type: 'video', media: [v1, video('v2')] }]);
    await draw({ timeline: timelineWith({ entries: [entry] }) });
    act(() => { cardFor('s1').props.onGalleryPress(entry); });
    expect(viewer().props).toEqual(expect.objectContaining({
      visible: true, initialIndex: 0, mediaType: 'video', isOwn: true,
    }));
    expect(viewer().props.media.map((m) => m.id)).toEqual(['v1', 'v2']);
  });
});

describe('ForYouList: loading, older history and errors', () => {
  it('shows a spinner and no rows while first loading', async () => {
    await draw({ timeline: timelineWith({ status: 'loading' }), events: [ev('up', '2027-01-05')] });
    expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(1);
    expect(tree.root.findByType(ActivityIndicator).props.size).toBe('large');
    expect(cards()).toHaveLength(0);
    expect(tree.root.findAllByType(ComingUp)).toHaveLength(0);
  });

  it('a failed first load says so with Try again, never an empty list', async () => {
    const timeline = timelineWith({ status: 'error', error: new Error('x') });
    await draw({ timeline });
    expect(texts()).toContain("Couldn't load memories");
    await pressByText('Try again');
    expect(timeline.retry).toHaveBeenCalledTimes(1);
  });

  it('loads older history as the end nears, once at a time', async () => {
    const timeline = timelineWith({ entries: [mem('s1', TODAY)], hasOlder: true });
    const props = await draw({ timeline });
    act(() => { list().props.onEndReached(); });
    expect(timeline.loadOlder).toHaveBeenCalledTimes(1);

    const busy = timelineWith({ ...timeline, loadingOlder: true, loadOlder: jest.fn() });
    await redraw({ ...props, timeline: busy });
    act(() => { list().props.onEndReached(); });
    expect(busy.loadOlder).not.toHaveBeenCalled();

    const done = timelineWith({ ...timeline, hasOlder: false, loadOlder: jest.fn() });
    await redraw({ ...props, timeline: done });
    act(() => { list().props.onEndReached(); });
    expect(done.loadOlder).not.toHaveBeenCalled();
  });

  it('shows a small spinner under the list while older history loads', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY)], hasOlder: true, loadingOlder: true }) });
    const spinners = tree.root.findAllByType(ActivityIndicator);
    expect(spinners).toHaveLength(1);
    expect(spinners[0].props.size).toBe('small');
    expect(cards()).toHaveLength(1);
  });

  it('a failed older load keeps what is shown and offers Try again', async () => {
    const timeline = timelineWith({ entries: [mem('s1', TODAY)], hasOlder: true, olderFailed: true });
    await draw({ timeline });
    expect(texts()).toContain("Couldn't load older memories");
    expect(cards()).toHaveLength(1);
    // No automatic retry on reaching the end again; Try again asks.
    act(() => { list().props.onEndReached(); });
    expect(timeline.loadOlder).not.toHaveBeenCalled();
    await pressByText('Try again');
    expect(timeline.loadOlder).toHaveBeenCalledTimes(1);
  });

  it('events that fail say so with Try again above the memories, which stay', async () => {
    const onRetryEvents = jest.fn();
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY)] }), eventsFailed: true, onRetryEvents });
    const failure = tree.root.findByProps({ testID: 'for-you-events-failure' });
    expect(failure.findAllByType(Text).map(textOf)).toContain("Couldn't load events");
    expect(cards()).toHaveLength(1);
    // Above the list, not one of its rows.
    expect(failure.findAllByType(ViewportFlatList)).toHaveLength(0);
    await pressByText('Try again', failure);
    expect(onRetryEvents).toHaveBeenCalledTimes(1);
  });

  it('no events failure line when events are fine', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY)] }) });
    expect(tree.root.findAllByProps({ testID: 'for-you-events-failure' })).toHaveLength(0);
  });

  it('draws today\'s 50-people note above the list when given', async () => {
    const note = 'Showing the first 50 of your family and friends.';
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY)] }), peopleNote: note });
    expect(tree.root.findByProps({ testID: 'for-you-people-note' }).props.children).toBe(note);
  });

  it('no people note without one', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY)] }) });
    expect(tree.root.findAllByProps({ testID: 'for-you-people-note' })).toHaveLength(0);
  });

  it('shows the given empty line on a ready list with nothing in it', async () => {
    await draw({ timeline: timelineWith({ entries: [] }), emptyText: 'Nothing from the people you chose' });
    expect(texts()).toContain('Nothing from the people you chose');
  });

  it('sets a colour on every Text it draws itself', async () => {
    await draw({
      timeline: timelineWith({ entries: [mem('s1', TODAY)], hasOlder: true, olderFailed: true }),
      eventsFailed: true,
      peopleNote: 'Note',
    });
    const flatStyle = (s) => (Array.isArray(s) ? s.reduce((a, x) => ({ ...a, ...flatStyle(x) }), {}) : (s || {}));
    const own = ["Couldn't load events", "Couldn't load older memories", 'Try again', 'Note'];
    tree.root.findAllByType(Text)
      .filter((t) => own.includes(textOf(t)))
      .forEach((t) => expect(flatStyle(t.props.style).color).toEqual(expect.any(String)));
  });
});

describe('ForYouList: the Journal premium card on Home (110 T004; FR-001 to FR-012)', () => {
  const colours = screenStyleColours('white');
  const flatStyle = (st) => (Array.isArray(st) ? st.reduce((a, x) => ({ ...a, ...flatStyle(x) }), {}) : (st || {}));
  const textNode = (scope, words) => scope.findAll((n) => n.type === Text && textOf(n) === words)[0];
  const RealDateTimeFormat = Intl.DateTimeFormat;

  beforeEach(() => {
    mockRealCard = true;
    // The header reads the phone's 12/24-hour setting; pin it to 12-hour.
    jest.spyOn(Intl, 'DateTimeFormat').mockImplementation((...args) => {
      const real = new RealDateTimeFormat(...args);
      return { ...real, format: real.format.bind(real), resolvedOptions: () => ({ ...real.resolvedOptions(), hourCycle: 'h12' }) };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('an own memory shows the calendar, "date · time" and the pencil, and no picture, name or "Me" (US1-1)', async () => {
    const own = mem('s1', '2026-11-24', {
      userId: 'me', author: undefined, time: { hour: 11, minute: 33 }, visibility: 'custom',
      sharedWith: ['a', 'b', 'c', 'd', 'e'],
    });
    await draw({ timeline: timelineWith({ entries: [own] }) });
    const card = cardFor('s1');
    const shown = card.findAllByType(Text).map(textOf);
    expect(shown).toContain('Nov 24, 2026 · 11:33 AM');
    expect(shown).toContain('calendar-outline');
    expect(card.findAll((n) => n.props.testID === 'memory-edit-s1' && typeof n.props.onPress === 'function')).not.toHaveLength(0);
    expect(shown).not.toContain('Nadia Sample');
    expect(shown).not.toContain('Me');
    expect(card.findAll((n) => n.props.testID === 'memory-relation-label')).toHaveLength(0);
    // The chip appears once T005 gives the card onChangeAudience; no name or picture either way.
  });

  it('never invents a time: the date by its precision (US1-2)', async () => {
    await draw({
      timeline: timelineWith({
        entries: [
          mem('d', '2026-11-24', { userId: 'me' }),
          mem('m', '2026-11-01', { userId: 'me', datePrecision: 'month' }),
          mem('y', '2026-01-01', { userId: 'me', datePrecision: 'year' }),
        ],
      }),
    });
    const dateOf = (id) => textOf(cardFor(id).findAll((n) => n.type === Text && n.props.testID === 'memory-date')[0]);
    expect(dateOf('d')).toBe('Nov 24, 2026');
    expect(dateOf('m')).toBe('November 2026');
    expect(dateOf('y')).toBe('2026');
  });

  it('draws "Read more" in the accent colour (FR-011)', async () => {
    const long = 'A long day by the sea. '.repeat(20);
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY, { contentBlocks: [{ type: 'text', content: long }] })] }) });
    const readMore = textNode(cardFor('s1'), 'Read more');
    expect(flatStyle(readMore.props.style).color).toBe(colours.panel.accent);
  });

  it('draws the "Not shared" status line in panel.warnText (FR-012)', async () => {
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY, { userId: 'me', shareState: 'refused' })] }) });
    const line = cardFor('s1').findAll((n) => n.type === Text && /^Not shared/.test(textOf(n)))[0];
    expect(line).toBeTruthy();
    expect(flatStyle(line.props.style).color).toBe(colours.panel.warnText);
  });

  it('keeps the "Waiting to share" and "Unfinished edit" lines (FR-012)', async () => {
    CaptureDraftStore.load.mockResolvedValueOnce({ entryLocalId: 's1' });
    await draw({ timeline: timelineWith({ entries: [mem('s1', TODAY, { userId: 'me', shareState: 'waiting' })] }) });
    const shown = cardFor('s1').findAllByType(Text).map(textOf);
    expect(shown).toContain('Waiting to share…');
    expect(shown).toContain('Unfinished edit — continue');
  });

  it('numbers two photos and a note 1, 2, 3 and draws the Journal map with no heading or pieces line (FR-007, FR-008, US1-4)', async () => {
    const SPOT = { lat: 51.5001, lng: -0.1401 };
    const entry = mem('s1', TODAY, {
      userId: 'me',
      contentBlocks: [
        {
          type: 'photos',
          media: [
            { id: 'p1', localId: 'p1', thumbnailUrl: 'https://cdn/p1.jpg', url: 'https://cdn/p1o.jpg', location: SPOT },
            { id: 'p2', localId: 'p2', thumbnailUrl: 'https://cdn/p2.jpg', url: 'https://cdn/p2o.jpg', location: SPOT },
          ],
        },
        { type: 'text', content: 'Lina fed the ducks', location: SPOT },
      ],
    });
    await draw({ timeline: timelineWith({ entries: [entry] }) });
    const card = cardFor('s1');
    const hostIds = card.findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string')
      .map((n) => n.props.testID);
    expect(hostIds).toEqual(expect.arrayContaining(['memory-map-slot', 'piece-badge-1', 'piece-badge-2', 'piece-badge-3']));
    expect(hostIds).not.toContain('piece-badge-4');
    const shown = card.findAllByType(Text).map(textOf);
    expect(shown).not.toContain('Where this happened');
    expect(shown.filter((t) => /^\d+ pieces?$/.test(t))).toEqual([]);
  });

  it('has the one-row footer with Gallery, fed by Home\'s like summary, and no round gallery button (FR-009)', async () => {
    const entry = mem('s1', TODAY, {
      contentBlocks: [{ type: 'photos', media: [photo('p1'), photo('p2')] }],
      likeSummary: { likes: 12, likedByMe: false },
    });
    await draw({ timeline: timelineWith({ entries: [entry] }) });
    const card = cardFor('s1');
    const gallery = card.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'memory-open-gallery');
    expect(gallery).toHaveLength(1);
    const footer = card.findAll((n) => n.type === EngagementSection || n.type === EngagementSection.type)[0];
    expect(footer.findAllByType(Text).map(textOf)).toContain('12');
    await act(async () => { gallery[0].props.onPress(); });
    expect(viewer().props).toEqual(expect.objectContaining({ visible: true, mediaType: 'photo', initialIndex: 0 }));
    expect(viewer().props.media.map((m) => m.id)).toEqual(['p1', 'p2']);
    // The old round button carried no testID and the 'images-outline' icon; only one Gallery icon now.
    expect(card.findAllByType(Text).map(textOf).filter((t) => t === 'images-outline')).toHaveLength(1);
  });

  // 110 T005 (FR-004, US1-1, US1-3; research R4): the sharing chip, once Home passes onChangeAudience.
  const chipOf = (serverId) => cardFor(serverId)
    .findAll((n) => n.type === TouchableOpacity && n.props.testID === `memory-audience-${serverId}`);

  it('an own memory shared with 5 people shows "5 people" on its chip, and a tap hands that memory up (US1-1, US1-3)', async () => {
    const onChangeAudience = jest.fn();
    const own = mem('s1', TODAY, {
      userId: 'me', author: undefined, visibility: 'custom', sharedWith: ['a', 'b', 'c', 'd', 'e'],
    });
    await draw({ timeline: timelineWith({ entries: [own] }), onChangeAudience });
    const chip = chipOf('s1');
    expect(chip).toHaveLength(1);
    expect(chip[0].findAllByType(Text).map(textOf)).toContain('5 people');
    await act(async () => { chip[0].props.onPress(); });
    expect(onChangeAudience).toHaveBeenCalledTimes(1);
    expect(onChangeAudience).toHaveBeenCalledWith(own);
  });

  it('uses the Journal\'s words on the chip: "1 person", "Only Me" (FR-004)', async () => {
    await draw({
      timeline: timelineWith({
        entries: [
          mem('one', TODAY, { userId: 'me', author: undefined, visibility: 'custom', sharedWith: ['a'] }),
          mem('me1', TODAY, { userId: 'me', author: undefined, visibility: 'private' }),
        ],
      }),
      onChangeAudience: jest.fn(),
    });
    expect(chipOf('one')[0].findAllByType(Text).map(textOf)).toContain('1 person');
    expect(chipOf('me1')[0].findAllByType(Text).map(textOf)).toContain('Only Me');
  });

  it('others\' memories show no chip, even with onChangeAudience (premium rule)', async () => {
    await draw({
      timeline: timelineWith({ entries: [mem('s2', TODAY, { visibility: 'custom', sharedWith: ['me', 'b'] })] }),
      onChangeAudience: jest.fn(),
    });
    expect(chipOf('s2')).toHaveLength(0);
    expect(cardFor('s2').findAllByType(Text).map(textOf)).not.toContain('2 people');
  });
});

describe('ForYouList: others\' memories keep picture, name and relationship (110 T006; FR-005, US2)', () => {
  const RealDateTimeFormat = Intl.DateTimeFormat;
  const hostsWithId = (card, id) => card.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
  const heartButtons = (card) => card.findAll((n) => n.props.accessibilityLabel === 'Add heart' || n.props.accessibilityLabel === 'Remove heart'
    || (typeof n.props.accessibilityLabel === 'string' && /heart/i.test(n.props.accessibilityLabel)));
  const omar = (extra = {}) => mem('o1', '2026-11-24', {
    userId: 'omar', author: { name: 'Omar Sample', avatarUrl: null }, time: { hour: 9, minute: 5 },
    visibility: 'custom', sharedWith: ['me', 'b'], ...extra,
  });

  beforeEach(() => {
    mockRealCard = true;
    jest.spyOn(Intl, 'DateTimeFormat').mockImplementation((...args) => {
      const real = new RealDateTimeFormat(...args);
      return { ...real, format: real.format.bind(real), resolvedOptions: () => ({ ...real.resolvedOptions(), hourCycle: 'h12' }) };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('shows the name, the relationship line, then the date with its time, and no chip, pencil or calendar (US2-1)', async () => {
    await draw({ timeline: timelineWith({ entries: [omar()] }), onChangeAudience: jest.fn(), relationOf: () => 'Family' });
    const card = cardFor('o1');
    const shown = card.findAllByType(Text).map(textOf);
    expect(shown).toContain('Omar Sample');
    const relation = hostsWithId(card, 'memory-relation-label');
    expect(relation).toHaveLength(1);
    expect(textOf(relation[0])).toBe('Family');
    expect(textOf(hostsWithId(card, 'memory-date')[0])).toBe('Nov 24, 2026 · 9:05 AM');
    expect(shown).not.toContain('calendar-outline');
    expect(hostsWithId(card, 'memory-audience-o1')).toHaveLength(0);
    expect(card.findAll((n) => n.props.testID === 'memory-edit-o1')).toHaveLength(0);
    expect(shown.indexOf('Omar Sample')).toBeLessThan(shown.indexOf('Nov 24, 2026 · 9:05 AM'));
  });

  it('shows the date by its precision, with no invented time (US2-1)', async () => {
    await draw({
      timeline: timelineWith({
        entries: [omar({ time: undefined, datePrecision: 'month', date: '2026-11-01' })],
      }),
    });
    expect(textOf(hostsWithId(cardFor('o1'), 'memory-date')[0])).toBe('November 2026');
  });

  it('draws the writer\'s initials when there is no picture (US2-1)', async () => {
    await draw({ timeline: timelineWith({ entries: [omar()] }) });
    expect(cardFor('o1').findAllByType(Text).map(textOf)).toContain('OS');
  });

  it('a read-only memory of someone else offers no heart and no comment (US2-2)', async () => {
    await draw({ timeline: timelineWith({ entries: [omar({ readOnly: true }), omar({ readOnly: false })].map((e, i) => ({ ...e, serverId: `r${i}`, localId: `r${i}` })) }) });
    expect(heartButtons(cardFor('r0'))).toHaveLength(0);
    expect(heartButtons(cardFor('r1')).length).toBeGreaterThan(0);
  });
});

describe('ForYouList: the whole chain (real timeline, real card, useMemoryEngagement)', () => {
  const N = 5;
  const comments = Array.from({ length: N }, (_, i) => ({
    id: `c${i}`, author: { id: 'rana', name: 'Rana Sample' }, text: `Old ${i}`, createdAt: Date.now() - (i + 1) * 1000,
  }));

  function Harness() {
    const timeline = useHomeTimeline(['me', 'rana']);
    return (
      <ForYouList
        timeline={timeline}
        events={[]}
        eventsFailed={false}
        onRetryEvents={() => {}}
        relationOf={relationOf}
        navigation={mockNav}
        today={TODAY}
      />
    );
  }

  beforeEach(() => {
    mockRealCard = true;
    const now = Date.now();
    const entries = [
      mem('s1', TODAY, { createdAt: now - HOUR, likeSummary: { likes: 1, likedByMe: false } }),
      mem('s2', '2026-12-20', { createdAt: now - 2 * HOUR, responsesCount: N, likeSummary: { likes: 2, likedByMe: false } }),
      mem('s3', '2026-12-10', { createdAt: now - 3 * HOUR, likeSummary: { likes: 4, likedByMe: false } }),
    ];
    getCalendar.mockResolvedValue({ days: [{ date: TODAY, count: 1 }, { date: '2026-12-20', count: 1 }, { date: '2026-12-10', count: 1 }] });
    getPeriod.mockImplementation(async (_t, { precision }) => (precision === 'month' ? entries : []));
    CommentsApi.getComments.mockImplementation(async (id) => (id === 's2' ? comments : []));
    CommentsApi.addComment.mockImplementation(async (id, text) => ({
      id: 'c-new', author: { id: 'me', name: 'Nadia Sample' }, text, createdAt: Date.now(),
    }));
  });

  async function mountChain() {
    await act(async () => {
      tree = renderer.create(<LookProvider initialLook="white"><Harness /></LookProvider>);
    });
    await flush();
  }

  /** The host card subtree drawing the memory `serverId` (the probe's only child is the real card). */
  const realCard = (serverId) => cardFor(serverId);
  const pressIcon = async (scope, name) => {
    const button = scope.findAll((n) => n.type === TouchableOpacity
      && n.findAllByType(Text).some((t) => textOf(t) === name))[0];
    await act(async () => { button.props.onPress(); });
    await flush();
  };

  it('a comment posted through the card counts N+1, once', async () => {
    await mountChain();
    expect(cards().map((c) => c.props.entry.serverId)).toEqual(['s1', 's2', 's3']);
    const card = realCard('s2');
    await pressIcon(card, 'chatbubble-outline'); // opens the comments
    const input = card.findAll((n) => n.type === TextInput && n.props.testID === 'response-input')[0];
    await act(async () => { input.props.onChangeText('Lovely day'); });
    await pressIcon(realCard('s2'), 'send');

    expect(CommentsApi.addComment).toHaveBeenCalledTimes(1);
    expect(CommentsApi.addComment).toHaveBeenCalledWith('s2', 'Lovely day');
    // The timeline holds N+1 for this memory (survives a reload of the card), the others untouched.
    expect(realCard('s2').props.entry.responsesCount).toBe(N + 1);
    expect(realCard('s1').props.entry.responsesCount).toBe(0);
    const shown = realCard('s2').findAllByType(Text).map(textOf);
    expect(shown).toContain(`View all ${N + 1} responses`);
    expect(shown).not.toContain(`View all ${N + 2} responses`);
    expect(shown).toContain(String(N + 1));
    expect(shown).not.toContain(String(N + 2));
    expect(shown).toContain('Lovely day');
  });

  it('a comment posted then deleted through the card is gone and the count is back to N (final review I1)', async () => {
    CommentsApi.deleteComment.mockResolvedValue(undefined);
    await mountChain();
    await pressIcon(realCard('s2'), 'chatbubble-outline');
    const input = realCard('s2').findAll((n) => n.type === TextInput && n.props.testID === 'response-input')[0];
    await act(async () => { input.props.onChangeText('Lovely day'); });
    await pressIcon(realCard('s2'), 'send');
    expect(realCard('s2').props.entry.responsesCount).toBe(N + 1);

    const trash = realCard('s2').findAll((n) => n.type === TouchableOpacity && n.props.testID === 'comment-delete-c-new')[0];
    await act(async () => { trash.props.onPress(); });
    await flush();
    const yes = realCard('s2').findAll((n) => n.type === TouchableOpacity
      && n.findAllByType(Text).some((t) => textOf(t) === 'Yes'))[0];
    await act(async () => { yes.props.onPress(); });
    await flush();

    expect(CommentsApi.deleteComment).toHaveBeenCalledWith('s2', 'c-new');
    expect(realCard('s2').props.entry.responsesCount).toBe(N);
    const shown = realCard('s2').findAllByType(Text).map(textOf);
    expect(shown).not.toContain('Lovely day');
    expect(shown).toContain(`View all ${N} responses`);
  });

  it('a heart on the third card changes only that memory', async () => {
    await mountChain();
    await pressIcon(realCard('s3'), 'heart-outline');
    expect(ReactionsApi.likeEntry).toHaveBeenCalledTimes(1);
    expect(ReactionsApi.likeEntry).toHaveBeenCalledWith('s3');
    expect(realCard('s3').props.likeSummary).toEqual({ likes: 5, likedByMe: true });
    expect(realCard('s1').props.likeSummary).toEqual({ likes: 1, likedByMe: false });
    expect(realCard('s2').props.likeSummary).toEqual({ likes: 2, likedByMe: false });
    // 110 T004: updated drawing lines -- were "5 reactions" / "1 reaction", Home's own footer row;
    // the premium card draws the Journal's one-row footer, which shows the count alone (R2).
    // Read from the footer alone, so no number badge or photo count can satisfy it.
    const footerTexts = (serverId) => realCard(serverId)
      .findAll((n) => n.type === EngagementSection || n.type === EngagementSection.type)[0]
      .findAllByType(Text).map(textOf);
    expect(footerTexts('s3')).toContain('5');
    expect(footerTexts('s3')).not.toContain('4');
    expect(footerTexts('s1')).toContain('1');
  });
});

// ---------------------------------------------------------------------------
// 110 T015 (FR-020; US6 scenarios 1 and 2; research R6): 073's Dark text lift reaches Home's
// premium card. No production code: `getJournalTextStyle` -> `resolveColour`, fed the premium
// card (`journalLook.colours.panel.card[0]`), already lightens a saved text colour in Dark to
// 4.5:1 and leaves Light exactly as saved. Drawn here through the real list and the real card.
// ---------------------------------------------------------------------------

describe('ForYouList: a saved memory text colour on Home\'s premium card (110 T015; FR-020, US6)', () => {
  const { LookService } = require('../../../services/LookService');
  const { contrastRatio } = require('../../../theme/journalLook');
  const NAVY = '#1F2A44'; // the person's saved text colour (test data)
  const WORDS = 'A navy note by the harbour';
  const savedLook = Object.freeze({
    journalType: null, backgroundId: null, font: null, textSize: null, textColour: NAVY,
  });
  const flatStyle = (st) => (Array.isArray(st) ? st.reduce((a, x) => ({ ...a, ...flatStyle(x) }), {}) : (st || {}));
  let defaultLook;

  beforeEach(() => {
    mockRealCard = true;
    defaultLook = LookService.getCachedLookSync.getMockImplementation();
    LookService.getCachedLookSync.mockImplementation(() => savedLook);
  });
  afterEach(() => {
    LookService.getCachedLookSync.mockImplementation(defaultLook);
  });

  async function drawIn(look, entry) {
    const props = {
      timeline: timelineWith({ entries: [entry] }),
      events: [],
      eventsFailed: false,
      onRetryEvents: jest.fn(),
      relationOf,
      navigation: mockNav,
      today: TODAY,
    };
    await act(async () => {
      tree = renderer.create(<LookProvider initialLook={look}><ForYouList {...props} /></LookProvider>);
    });
    await flush();
  }
  const wordsColour = () => {
    const node = cardFor('s1').findAll((n) => n.type === Text && textOf(n) === WORDS)[0];
    expect(node).toBeTruthy();
    return flatStyle(node.props.style).color;
  };
  const memory = () => mem('s1', TODAY, { userId: 'me', contentBlocks: [{ type: 'text', content: WORDS }] });

  it('Dark: the navy text is drawn lightened to at least 4.5:1 against the Dark premium card (US6-1)', async () => {
    const entry = memory();
    await drawIn('dark', entry);
    const card = screenStyleColours('dark').panel.card[0];
    expect(cardFor('s1').props.journalLook.colours.panel.card[0]).toBe(card);
    // The saved navy itself does not read on the Dark card, so the lift is what is being proven.
    expect(contrastRatio(NAVY, card)).toBeLessThan(4.5);
    const drawn = wordsColour();
    expect(drawn).not.toBe(NAVY);
    expect(drawn).not.toBe(screenStyleColours('dark').panel.text); // lightened, never replaced
    expect(contrastRatio(drawn, card)).toBeGreaterThanOrEqual(4.5);
  });

  it('Light: the same memory draws the saved navy exactly (US6-2)', async () => {
    await drawIn('white', memory());
    expect(wordsColour()).toBe(NAVY);
  });

  it('the saved colour and the memory are unchanged after drawing in Dark (FR-020)', async () => {
    const entry = memory();
    const before = JSON.parse(JSON.stringify(entry));
    await drawIn('dark', entry);
    expect(wordsColour()).not.toBe(NAVY);
    expect(entry).toEqual(before);
    expect(LookService.getCachedLookSync().textColour).toBe(NAVY);
  });
});
