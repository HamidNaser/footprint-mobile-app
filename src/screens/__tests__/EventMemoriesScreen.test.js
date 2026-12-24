/**
 * 070 T051 -- "Memories from this day" for an event (FR-011, FR-012, FR-014, FR-017,
 * US3-AS3/AS4/AS5, US1-AS3). Picture: a-p-all / a-p-added. The memories call is mocked. Each memory is
 * drawn by the app's own JournalEntryCard (a probe here, found by type, so the props the screen hands
 * it can be read), which gives the like, comment and share and the author's own actions (the pencil,
 * `onEdit`). The screen adds the small "who sees it through the event" line for the author only.
 */

import React from 'react';
import { create, act } from 'react-test-renderer';
import { Text, FlatList, TouchableOpacity, Alert } from 'react-native';
import { openMemoryToWrite } from '../../services/openMemoryToWrite';
import EventMemoriesScreen from '../EventMemoriesScreen';
import { JournalEntryCard } from '../../components/journal/JournalEntryCard';
import { EventsApi } from '../../api';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    ...actual,
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }) => ReactLib.createElement(T, null, name ?? '') };
});
jest.mock('../../components/journal/JournalEntryCard', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  return {
    JournalEntryCard: ({ entry, user }) => ReactLib.createElement(T, null, `card:${entry.serverId}:${user?.name}`),
  };
});
jest.mock('../../components/journal', () => ({ EntryGalleryModal: () => null, FullScreenMediaViewer: () => null }));
const mockOpenEdit = jest.fn();
jest.mock('../../hooks/useOpenMemoryEdit', () => ({ useOpenMemoryEdit: () => mockOpenEdit }));
jest.mock('../../services/openMemoryToWrite', () => ({ openMemoryToWrite: jest.fn() }));
jest.mock('../../hooks/mediaVisibility', () => ({
  useViewableKeys: () => ({ isViewable: () => true, onViewableItemsChanged: () => {}, viewabilityConfig: {} }),
}));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' }, accessToken: 'tok' }) }));
jest.mock('../../api', () => ({ EventsApi: { getEventMemories: jest.fn(), takeOffEventMemory: jest.fn() } }));

const listeners = {};
const mockNavigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  addListener: jest.fn((name, fn) => { listeners[name] = fn; return () => { delete listeners[name]; }; }),
};
let mockParams;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ params: mockParams }),
}));

const EVENT = { id: 'ev1', title: "Grandpa Yusuf's 80th", date: '2026-06-12T18:00:00.000Z', status: 'published' };
const mem = (id, extra = {}) => ({
  localId: id,
  serverId: id,
  userId: 'u-other',
  isMine: false,
  eventAudience: null,
  contentBlocks: [],
  author: { id: 'u-other', name: `Author ${id}` },
  ...extra,
});
const page = (items, total = items.length, nextCursor = null) => ({ total, items, nextCursor });

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children);
const texts = (tree) => tree.root.findAllByType(Text).map(textOf).filter((v) => typeof v === 'string');
const buttonWith = (tree, label) => tree.root.findAllByType(TouchableOpacity)
  .find((b) => b.findAllByType(Text).some((t) => textOf(t) === label));
const press = async (tree, label) => {
  const b = buttonWith(tree, label);
  if (!b) throw new Error(`no button "${label}"`);
  await act(async () => { await b.props.onPress(); });
};
const cards = (tree) => tree.root.findAllByType(JournalEntryCard);
const cardIds = (tree) => cards(tree).map((c) => c.props.entry.serverId);

const render = async (params = {}) => {
  mockParams = { eventId: 'ev1', event: EVENT, ...params };
  let tree;
  await act(async () => { tree = create(<EventMemoriesScreen />); });
  return tree;
};

beforeEach(() => {
  jest.clearAllMocks();
  Object.keys(listeners).forEach((k) => delete listeners[k]);
  EventsApi.getEventMemories.mockReset();
  EventsApi.getEventMemories.mockResolvedValue(page([]));
});

describe('the list (US3-AS3, FR-011)', () => {
  it('shows the event name, "Memories from this day", and each memory through the journal card with its author', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a'), mem('b')]));
    const tree = await render();
    const t = texts(tree);
    expect(t).toContain("Grandpa Yusuf's 80th");
    expect(t).toContain('Memories from this day');
    expect(cardIds(tree)).toEqual(['a', 'b']);
    expect(t).toEqual(expect.arrayContaining(['card:a:Author a', 'card:b:Author b']));
    expect(EventsApi.getEventMemories).toHaveBeenCalledWith('ev1', expect.objectContaining({ limit: 20 }));
  });

  it('hands the card the viewer id, the gallery presses and the pencil, so like, comment and share are the card\'s own', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a')]));
    const props = cards(await render())[0].props;
    expect(props.currentUserId).toBe('me');
    expect(typeof props.onEdit).toBe('function');
    expect(typeof props.onGalleryPress).toBe('function');
    expect(typeof props.onPhotoPress).toBe('function');
    expect(typeof props.onVideoPress).toBe('function');
  });

  it('says so when there is nothing yet, and when the memories could not be loaded', async () => {
    const empty = await render();
    expect(texts(empty)).toContain('No memories yet.');
    EventsApi.getEventMemories.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    const failed = await render();
    expect(texts(failed)).toContain('Memories could not be loaded.');
    expect(cards(failed)).toHaveLength(0);
  });

  it('a 404 (not for you) shows no memories and no add button', async () => {
    EventsApi.getEventMemories.mockRejectedValue(Object.assign(new Error('x'), { status: 404 }));
    const tree = await render();
    expect(cards(tree)).toHaveLength(0);
    expect(buttonWith(tree, '+ Add a memory')).toBeUndefined();
  });

  it('pages with the cursor, newest first, when the end of the list is reached', async () => {
    EventsApi.getEventMemories
      .mockResolvedValueOnce(page([mem('a'), mem('b')], 3, 'c1'))
      .mockResolvedValueOnce(page([mem('c')], 3, null));
    const tree = await render();
    expect(cardIds(tree)).toEqual(['a', 'b']);
    await act(async () => { tree.root.findByType(FlatList).props.onEndReached(); });
    expect(EventsApi.getEventMemories).toHaveBeenLastCalledWith('ev1', expect.objectContaining({ cursor: 'c1' }));
    expect(cardIds(tree)).toEqual(['a', 'b', 'c']);
    await act(async () => { tree.root.findByType(FlatList).props.onEndReached(); });
    expect(EventsApi.getEventMemories).toHaveBeenCalledTimes(2);
  });

  it('shows the memory just added on top, marked, when opened with highlightEntryId (US1-AS3)', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a'), mem('b'), mem('new')]));
    const tree = await render({ highlightEntryId: 'new' });
    expect(cardIds(tree)).toEqual(['new', 'a', 'b']);
    expect(tree.root.findAll((n) => n.props.testID === 'event-memory-highlight-new').length).toBeGreaterThan(0);
    expect(tree.root.findAll((n) => n.props.testID === 'event-memory-highlight-a')).toHaveLength(0);
  });
});

describe('"+ Add a memory" (FR-014, FR-017)', () => {
  it('is at the bottom of a published event and opens the add page with the event', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a')]));
    const tree = await render();
    await press(tree, '+ Add a memory');
    expect(mockNavigation.navigate).toHaveBeenCalledWith('AddEventMemory', { eventId: 'ev1', event: EVENT });
  });

  it('is offered when there are no memories yet', async () => {
    expect(buttonWith(await render(), '+ Add a memory')).toBeDefined();
  });

  it('is not offered while loading or after a failed load (fail closed)', async () => {
    EventsApi.getEventMemories.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    expect(buttonWith(await render(), '+ Add a memory')).toBeUndefined();
    EventsApi.getEventMemories.mockReturnValue(new Promise(() => {}));
    expect(buttonWith(await render(), '+ Add a memory')).toBeUndefined();
  });

  it('is not offered for a cancelled event, whose memories are still listed', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a')]));
    const tree = await render({ event: { ...EVENT, status: 'cancelled' } });
    expect(buttonWith(tree, '+ Add a memory')).toBeUndefined();
    expect(cardIds(tree)).toEqual(['a']);
  });
});

describe('the author\'s own memory (FR-012, US3-AS4)', () => {
  it('shows who sees it through the event, to the author only', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([
      mem('m1', { isMine: true, userId: 'me', eventAudience: 'everyone_invited' }),
      mem('m2', { isMine: true, userId: 'me', eventAudience: 'only_me' }),
      mem('m3', { isMine: true, userId: 'me', eventAudience: 'chosen' }),
      mem('o1', { eventAudience: 'everyone_invited' }),
    ]));
    const tree = await render();
    const line = (id) => tree.root.findAll((n) => n.props.testID === `event-memory-audience-${id}`);
    expect(line('m1').length).toBeGreaterThan(0);
    expect(texts(tree).filter((t) => ['Everyone invited', 'Only me', 'Chosen people'].includes(t)))
      .toEqual(['Everyone invited', 'Only me', 'Chosen people']);
    expect(line('o1')).toHaveLength(0);
  });

  it('shows no line when the audience is not known', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('m1', { isMine: true, userId: 'me', eventAudience: null })]));
    const tree = await render();
    expect(tree.root.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('event-memory-audience-'))).toHaveLength(0);
  });
});

describe('the pencil on a memory with no local copy (FR-012 fix)', () => {
  it('stores the memory on the phone first, then opens the edit page with the stored row', async () => {
    const own = mem('m1', { isMine: true, userId: 'me' });
    EventsApi.getEventMemories.mockResolvedValue(page([own]));
    const stored = { localId: 'local-1', serverId: 'm1', userId: 'me' };
    openMemoryToWrite.mockResolvedValue(stored);
    const tree = await render();
    await act(async () => { await cards(tree)[0].props.onEdit(own); });
    expect(openMemoryToWrite).toHaveBeenCalledWith('m1');
    expect(mockOpenEdit).toHaveBeenCalledWith(stored);
  });

  it('says so and opens nothing when the memory cannot be fetched', async () => {
    const own = mem('m1', { isMine: true, userId: 'me' });
    EventsApi.getEventMemories.mockResolvedValue(page([own]));
    openMemoryToWrite.mockRejectedValue(new Error('offline'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render();
    await act(async () => { await cards(tree)[0].props.onEdit(own); });
    expect(mockOpenEdit).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalled();
    alert.mockRestore();
  });
});

describe('coming back (a memory deleted or taken off elsewhere)', () => {
  it('asks again when the screen is focused again, so a deleted memory leaves the list and the count', async () => {
    EventsApi.getEventMemories.mockResolvedValueOnce(page([mem('a'), mem('b')]));
    const tree = await render();
    expect(cardIds(tree)).toEqual(['a', 'b']);
    EventsApi.getEventMemories.mockResolvedValueOnce(page([mem('b')]));
    await act(async () => { listeners.blur?.(); });
    await act(async () => { listeners.focus(); });
    expect(cardIds(tree)).toEqual(['b']);
  });

  it('does not ask twice on the first focus', async () => {
    await render();
    await act(async () => { listeners.focus?.(); });
    expect(EventsApi.getEventMemories).toHaveBeenCalledTimes(1);
  });
});

describe('going back', () => {
  it('the back arrow goes back', async () => {
    const tree = await render();
    await act(async () => { tree.root.findByProps({ testID: 'event-memories-back' }).props.onPress(); });
    expect(mockNavigation.goBack).toHaveBeenCalled();
  });
});

describe('"Take off this event" (FR-012, FR-013, US4-AS5, US4-AS6)', () => {
  const MINE = () => mem('m1', { isMine: true, userId: 'me' });

  it("is handed to the card for the author's own memories only, never for anyone else's", async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([MINE(), mem('o1'), mem('o2', { userId: 'host' })]));
    const tree = await render();
    const byId = Object.fromEntries(cards(tree).map((c) => [c.props.entry.serverId, c.props.extraAction]));
    expect(byId.m1).toEqual(expect.objectContaining({ label: 'Take off this event', onPress: expect.any(Function) }));
    expect(byId.o1).toBeUndefined();
    expect(byId.o2).toBeUndefined();
  });

  it("even the host sees no take-off on other people's memories", async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('o1', { isMine: false, userId: 'u-other' })]));
    const tree = await render({ event: { ...EVENT, host: { id: 'me' } } });
    expect(cardIds(tree)).toEqual(['o1']);
    expect(cards(tree)[0].props.extraAction).toBeUndefined();
  });

  it('removes the memory from the list and lowers the count after it works (no confirmation)', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([MINE(), mem('b')], 2));
    EventsApi.takeOffEventMemory.mockResolvedValue(true);
    const tree = await render();
    expect(texts(tree)).toContain('2 memories');
    await act(async () => { await cards(tree)[0].props.extraAction.onPress(cards(tree)[0].props.entry); });
    expect(EventsApi.takeOffEventMemory).toHaveBeenCalledWith('ev1', 'm1');
    expect(cardIds(tree)).toEqual(['b']);
    expect(texts(tree)).toContain('1 memory');
  });

  it('on failure says so plainly and the memory stays', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([MINE()], 1));
    EventsApi.takeOffEventMemory.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render();
    await act(async () => { await cards(tree)[0].props.extraAction.onPress(cards(tree)[0].props.entry); });
    expect(cardIds(tree)).toEqual(['m1']);
    expect(texts(tree)).toContain('1 memory');
    expect(alert).toHaveBeenCalledWith('Not taken off', expect.stringContaining('still on this event'));
    alert.mockRestore();
  });

  it('is offered on a cancelled event too, which keeps its memories (FR-014)', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([MINE()]));
    const tree = await render({ event: { ...EVENT, status: 'cancelled' } });
    expect(cardIds(tree)).toEqual(['m1']);
    expect(buttonWith(tree, '+ Add a memory')).toBeUndefined();
    expect(cards(tree)[0].props.extraAction.label).toBe('Take off this event');
  });
});

describe("ownership from the author id when the Hub sends no isMine (070 review C1)", () => {
  const hub = (id, userId, eventAudience) => {
    const { isMine, ...rest } = mem(id, { userId, eventAudience, author: { id: userId, name: 'A' } });
    return rest; // the Hub's real shape: no isMine field
  };

  it('shows take-off and the audience line when the author is the signed-in user', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([hub('m1', 'me', 'only_me')]));
    const tree = await render();
    expect(cards(tree)[0].props.extraAction).toEqual(expect.objectContaining({ label: 'Take off this event' }));
    expect(tree.root.findAll((n) => n.props.testID === 'event-memory-audience-m1').length).toBeGreaterThan(0);
  });

  it('shows neither when the author is someone else', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([hub('o1', 'u-other', 'everyone_invited')]));
    const tree = await render();
    expect(cards(tree)[0].props.extraAction).toBeUndefined();
    expect(tree.root.findAll((n) => n.props.testID === 'event-memory-audience-o1')).toHaveLength(0);
  });
});
