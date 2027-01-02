/**
 * 086 T010 (FR-001 to FR-004, FR-012, FR-013, FR-016, FR-033, FR-035, FR-036, FR-037; US1-1):
 * the New Home screen and its plug-in.
 *
 * `NewPage` → `NewHeader` "Aqrava" (the frame's coloured calendar opening Events, gold bell with
 * no action, the person's picture opening Profile) → `UnderlineTabs` For You (first),
 * Suggestions (badge = `useWaitingCount`, none for 0 or unknown), To write → today's
 * `MemoryAnsweredNote` under the tabs with its Open and close → the For You list
 * (`ForYouList`, stood in here as a probe: T009 tests it). People come from `useHomeBook` and
 * events from `useHomeEvents`, both on the option's chip (fixed at Everyone = `all` until the
 * Filter, T013 to T015). "Couldn't load your family and friends" with Try again; today's line per
 * chip when nobody is in it, and as the list's empty line; today's 50-people note. Each return
 * to Home re-reads people and events (the newest memories re-read themselves in
 * `useHomeTimeline`, T004). No date bar, chips, faces row, story card or add button.
 *
 * The add button itself is the navigator's: `homeSlot.navigator.test.js` checks it.
 */
import React from 'react';
import { Alert, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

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
  const { Text: T } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(T, { testID: `icon-${name}`, style: { color: 'black' } }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon, MaterialCommunityIcons: Icon };
});

/** Every focus callback mounted; calling them all is "Home took focus again". */
const mockFocusers = new Set();
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useFocusEffect: (callback) => {
    const ReactLib = require('react');
    ReactLib.useEffect(() => {
      mockFocusers.add(callback);
      callback();
      return () => { mockFocusers.delete(callback); };
    }, [callback]);
  },
}));
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: 'white', palette: require('../../../theme/palettes').palettes.white }),
}));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../components/Avatar', () => {
  const Avatar = () => null;
  Avatar.displayName = 'AvatarProbe';
  return Avatar;
});
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', name: 'Nadia Sample', avatarUrl: 'https://pic/me.jpg' }, accessToken: 'tok' }),
}));

const mockUseHomeBook = jest.fn();
jest.mock('../../../hooks/useHomeBook', () => ({ useHomeBook: (...args) => mockUseHomeBook(...args) }));
const mockUseHomeEvents = jest.fn();
jest.mock('../../../hooks/useHomeEvents', () => ({ useHomeEvents: (...args) => mockUseHomeEvents(...args) }));
const mockUseWaitingCount = jest.fn();
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: (...args) => mockUseWaitingCount(...args) }));
const mockUseAnsweredMemoryNote = jest.fn();
jest.mock('../../../hooks/useAnsweredMemoryNote', () => ({
  useAnsweredMemoryNote: (...args) => mockUseAnsweredMemoryNote(...args),
}));
const mockUseHomeTimeline = jest.fn();
jest.mock('../useHomeTimeline', () => ({ useHomeTimeline: (...args) => mockUseHomeTimeline(...args) }));
/**
 * T015: with people chosen the screen reads the connections (and favourites for Favorites) itself,
 * through the calls `useHomeBook` uses; Choose people reads them and the summaries too.
 */
const mockGetConnections = jest.fn();
const mockGetFavourites = jest.fn();
jest.mock('../../../services/HomeService', () => ({
  getConnections: (...a) => mockGetConnections(...a),
  getFavourites: (...a) => mockGetFavourites(...a),
}));
jest.mock('../../../api/AuthorSummaryApi', () => ({ getAuthorSummaries: () => new Promise(() => {}) }));

/** The list and the answered note as probes: their props are what this file reads. */
/** Every timeline the list probe was handed, render by render. */
const mockListRenders = [];
jest.mock('../ForYouList', () => {
  const ForYouList = (props) => { mockListRenders.push(props.timeline); return null; };
  ForYouList.displayName = 'ForYouListProbe';
  return { __esModule: true, ForYouList, default: ForYouList };
});
jest.mock('../../../components/requests/MemoryAnsweredNote', () => {
  const Note = () => null;
  Note.displayName = 'MemoryAnsweredNoteProbe';
  return { __esModule: true, default: Note };
});

/**
 * T020: the To write list reads through the real `useStoryBacklog` over a stood-in server call,
 * so a focus re-read is the hook's own; the list itself is a probe (shared/toWrite tests it).
 */
const mockGetStoryBacklog = jest.fn();
jest.mock('../../../api/StoryBacklogApi', () => ({
  getStoryBacklog: (...a) => mockGetStoryBacklog(...a),
  skipStory: jest.fn(),
  unskipStory: jest.fn(),
}));
/** Every ToWriteList instance ever mounted (a new one = its open cards were lost). */
const mockToWriteMounts = [];
jest.mock('../../shared/toWrite/ToWriteList', () => {
  const ReactLib = require('react');
  const ToWriteList = (props) => {
    ReactLib.useEffect(() => { mockToWriteMounts.push(props.backlog); }, []);
    return null;
  };
  ToWriteList.displayName = 'ToWriteListProbe';
  return { __esModule: true, ToWriteList, default: ToWriteList };
});
/** T022: today's Suggestions as a probe; its own tests cover what it draws. */
const mockSuggestionsMounts = [];
jest.mock('../../../components/suggestions/SuggestionsView', () => {
  const ReactLib = require('react');
  const SuggestionsView = () => {
    ReactLib.useEffect(() => { mockSuggestionsMounts.push(1); }, []);
    return null;
  };
  SuggestionsView.displayName = 'SuggestionsViewProbe';
  return { __esModule: true, default: SuggestionsView };
});

/**
 * 110 T005: the "Who can see it?" flow as a probe (its own tests cover the sheet), and the phone's
 * rows, which the chip's memory (carrying the server's id) is looked up in before the flow opens.
 */
jest.mock('../../../components/journal/ChangeAudienceFlow', () => {
  const Flow = () => null;
  Flow.displayName = 'ChangeAudienceFlowProbe';
  return { __esModule: true, default: Flow, ChangeAudienceFlow: Flow };
});
const mockGetEntryByLocalId = jest.fn();
const mockGetEntryByServerId = jest.fn();
jest.mock('../../../services/DatabaseService', () => ({
  DatabaseService: {
    getEntryByLocalId: (...a) => mockGetEntryByLocalId(...a),
    getEntryByServerId: (...a) => mockGetEntryByServerId(...a),
  },
}));
const mockOpenMemoryToWrite = jest.fn();
jest.mock('../../../services/openMemoryToWrite', () => ({
  __esModule: true,
  openMemoryToWrite: (...a) => mockOpenMemoryToWrite(...a),
  default: (...a) => mockOpenMemoryToWrite(...a),
}));

const NewHomeScreen = require('../NewHomeScreen').default;
const ChangeAudienceFlow = require('../../../components/journal/ChangeAudienceFlow').default;
const { FilterSheet } = require('../FilterSheet');
const { ForYouList } = require('../ForYouList');
const MemoryAnsweredNote = require('../../../components/requests/MemoryAnsweredNote').default;
const { ToWriteList } = require('../../shared/toWrite/ToWriteList');
const SuggestionsView = require('../../../components/suggestions/SuggestionsView').default;
const { useFrameColours } = require('../../frame/useFrameColours');
const { NewPage } = require('../../frame/NewPage');
const { NewHeader } = require('../../frame/NewHeader');
const { UnderlineTabs } = require('../../frame/UnderlineTabs');
const { CalendarStarIcon, GoldBellIcon } = require('../../frame/icons');
const home = require('../../screens/home').default;
const { getNewScreen, getStackRoutes } = require('../../registry');

global.IS_REACT_ACT_ENVIRONMENT = true;

const relationOf = (id) => (id === 'me' ? 'Me' : 'Family');
const people = (...ids) => ids.map((id) => ({ id }));
const readyBook = (over = {}) => ({
  status: 'ready', failure: null, people: people('me', 'p-1'), capped: false, relationOf, retry: jest.fn(), ...over,
});
const timeline = { status: 'ready', entries: [], hasOlder: false, retry: jest.fn(), refresh: jest.fn(), update: jest.fn() };
const eventsResult = (over = {}) => ({ events: [{ id: 'e-1', date: '2026-12-30' }], status: 'ready', days: [], retry: jest.fn(), ...over });
const noteResult = (over = {}) => ({ item: null, close: jest.fn(), ...over });

const CONNECTIONS = { self: 'me', family: ['p-1', 'p-2'], friends: ['p-3'], past: [] };

const navigation = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) };

let tree;
const mount = async (props = {}) => {
  await act(async () => { tree = renderer.create(<NewHomeScreen navigation={navigation} route={{ name: 'HomeMain' }} {...props} />); });
  return tree;
};
const byTestID = (id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const texts = () => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const list = () => tree.root.findAllByType(ForYouList);
/** The pressable itself (not its host view), by testID. */
const pressable = (id) => tree.root.find((n) => n.props.testID === id && typeof n.type !== 'string');
const press = async (id) => { await act(async () => { pressable(id).props.onPress(); }); };

beforeEach(() => {
  mockFocusers.clear();
  mockNavigate.mockClear();
  navigation.navigate.mockClear();
  mockUseHomeBook.mockReset().mockReturnValue(readyBook());
  mockUseHomeEvents.mockReset().mockReturnValue(eventsResult());
  mockUseWaitingCount.mockReset().mockReturnValue(null);
  mockUseAnsweredMemoryNote.mockReset().mockReturnValue(noteResult());
  mockUseHomeTimeline.mockReset().mockReturnValue(timeline);
  mockGetConnections.mockReset().mockResolvedValue(CONNECTIONS);
  mockGetFavourites.mockReset().mockResolvedValue([]);
  mockGetStoryBacklog.mockReset().mockResolvedValue({ places: [], skipped: [], count: 0 });
  mockToWriteMounts.length = 0;
  mockSuggestionsMounts.length = 0;
});
afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('the Home stub (084 phone-plug-in.md)', () => {
  it('holds the New Home screen, with no extra pages', () => {
    expect(home.Screen).toBe(NewHomeScreen);
    expect(home.routes).toBeUndefined();
    expect(getNewScreen('home')).toBe(home);
    expect(getStackRoutes('home')).toEqual([]);
  });

  it('has a Preview (the picker card) that draws the three tabs without a navigator or requests', async () => {
    expect(typeof home.Preview).toBe('function');
    await act(async () => { tree = renderer.create(<home.Preview width={74} height={104} />); });
    expect(tree.root.findAllByType(NewPage)[0].props.preview).toBe(true);
    expect(tree.root.findByType(UnderlineTabs).props.tabs.map((t) => t.label)).toEqual(['For You', 'Suggestions', 'To write']);
    expect(mockUseHomeBook).not.toHaveBeenCalled();
  });
});

describe('the frame: page, header, tabs (FR-001, FR-002, FR-037, US1-1)', () => {
  it('draws NewPage and NewHeader "Aqrava" with the calendar, the bell and the picture', async () => {
    await mount();
    expect(tree.root.findAllByType(NewPage)).toHaveLength(1);
    const header = tree.root.findByType(NewHeader);
    expect(header.props.title).toBe('Aqrava');
    expect(header.props.onBack).toBeUndefined();
    expect(header.props.showCalendar).not.toBe(false);
    expect(header.props.showIcons).not.toBe(false);
    // The frame's own coloured calendar and gold bell (FR-037 colours live in the theme).
    expect(tree.root.findAllByType(CalendarStarIcon)).toHaveLength(1);
    expect(tree.root.findAllByType(GoldBellIcon)).toHaveLength(1);
    expect(byTestID('new-header-profile')).toHaveLength(1);
    expect(tree.root.findByProps({ testID: 'new-header-title' }).props.children).toBe('Aqrava');
  });

  it('the calendar opens Events and the picture opens Profile; the bell does nothing', async () => {
    await mount();
    await press('new-header-events');
    expect(mockNavigate).toHaveBeenCalledWith('Events');
    await press('new-header-profile');
    expect(mockNavigate).toHaveBeenCalledWith('Profile');
    expect(pressable('new-header-bell').props.onPress).toBeUndefined();
  });

  it('tabs are For You (first, chosen), Suggestions and To write', async () => {
    await mount();
    const tabs = tree.root.findByType(UnderlineTabs);
    expect(tabs.props.tabs.map((t) => t.id)).toEqual(['foryou', 'suggestions', 'towrite']);
    expect(tabs.props.tabs.map((t) => t.label)).toEqual(['For You', 'Suggestions', 'To write']);
    expect(tabs.props.activeId).toBe('foryou');
  });

  it('Suggestions carries the useWaitingCount badge', async () => {
    mockUseWaitingCount.mockReturnValue(2);
    await mount();
    expect(mockUseWaitingCount).toHaveBeenCalledWith('tok', navigation);
    expect(byTestID('underline-tab-badge-text-suggestions')[0].props.children).toBe('2');
  });

  it.each([[0], [null], [undefined]])('no badge for a count of %p', async (count) => {
    mockUseWaitingCount.mockReturnValue(count);
    await mount();
    expect(byTestID('underline-tab-badge-suggestions')).toHaveLength(0);
    expect(byTestID('underline-tab-badge-towrite')).toHaveLength(0);
  });

  it('choosing another tab moves the underline and hides the For You list', async () => {
    await mount();
    await press('underline-tab-suggestions');
    expect(tree.root.findByType(UnderlineTabs).props.activeId).toBe('suggestions');
    expect(list()).toHaveLength(0);
    await press('underline-tab-towrite');
    expect(tree.root.findByType(UnderlineTabs).props.activeId).toBe('towrite');
    expect(list()).toHaveLength(0);
    await press('underline-tab-foryou');
    expect(list()).toHaveLength(1);
  });

  it('has no date bar, chips, faces row, story card or "Following" (FR-033)', async () => {
    await mount();
    const all = texts();
    ['Home', 'Following', 'All', '★ Favorites', 'Nothing here yet today.'].forEach((t) => expect(all).not.toContain(t));
    ['home-faces', 'home-capped-note', 'journal-date-bar', 'story-card'].forEach((id) => expect(byTestID(id)).toHaveLength(0));
  });
});

// 110 T013 (FR-018, US4-3): what Home has always lacked or kept stays so after the premium card.
// Tabs, the To write list (104's ToWriteList), the Filter icon and "no date bar" are also held by the
// cases above; these add "no ⋯ menu" and "no round + button", on every tab.
describe('110: no ⋯ menu and no round + button on Home (FR-018)', () => {
  const roundButtons = () => byTestID('round-icon-button');
  const labels = () => tree.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && typeof n.type === 'string')
    .map((n) => n.props.accessibilityLabel);

  it.each([['foryou'], ['suggestions'], ['towrite']])('on %s: the only round button is Filter; no ⋯, + or More', async (tab) => {
    await mount();
    if (tab !== 'foryou') await press(`underline-tab-${tab}`);
    const all = texts();
    ['⋯', '...', '…', '+', '＋'].forEach((t) => expect(all).not.toContain(t));
    expect(labels().filter((l) => /^(more|menu|add|new|add memory|write)$/i.test(l))).toEqual([]);
    const rounds = roundButtons().map((n) => n.props.accessibilityLabel);
    expect(rounds).toEqual(tab === 'foryou' ? ['Filter'] : []);
    ['home-add', 'home-plus', 'home-fab', 'home-more', 'home-menu', 'journal-date-bar'].forEach((id) => expect(byTestID(id)).toHaveLength(0));
  });
});

describe('the answered-question note (FR-003)', () => {
  it('sits under the tabs, on every tab, with today\'s Open and close', async () => {
    const close = jest.fn();
    const item = { id: 'q-1', answerEntryId: 'entry-9' };
    mockUseAnsweredMemoryNote.mockReturnValue(noteResult({ item, close }));
    await mount();
    expect(mockUseAnsweredMemoryNote).toHaveBeenCalledWith('tok');

    // Under the tabs: after them in drawing order, before the list.
    const order = tree.root.findAll((n) => [UnderlineTabs, MemoryAnsweredNote, ForYouList].includes(n.type))
      .map((n) => n.type);
    expect(order).toEqual([UnderlineTabs, MemoryAnsweredNote, ForYouList]);

    const note = tree.root.findByType(MemoryAnsweredNote);
    expect(note.props.item).toBe(item);
    expect(note.props.onClose).toBe(close);
    const before = Date.now();
    act(() => { note.props.onOpen(item); });
    expect(navigation.navigate).toHaveBeenCalledWith('Journal', {
      openMemory: { entryId: 'entry-9', returnTo: 'Home', requestedAt: expect.any(Number) },
    });
    expect(navigation.navigate.mock.calls[0][1].openMemory.requestedAt).toBeGreaterThanOrEqual(before);

    navigation.navigate.mockClear();
    act(() => { note.props.onOpen({ id: 'q-2' }); });
    expect(navigation.navigate).not.toHaveBeenCalled();

    await press('underline-tab-suggestions');
    expect(tree.root.findAllByType(MemoryAnsweredNote)).toHaveLength(1);
  });
});

describe('people, events and the list (FR-012, FR-016, FR-035, FR-036)', () => {
  it('reads people and events on the option\'s chip (Everyone = all) and hands them to the list', async () => {
    const book = readyBook();
    const evts = eventsResult();
    mockUseHomeBook.mockReturnValue(book);
    mockUseHomeEvents.mockReturnValue(evts);
    await mount();
    expect(mockUseHomeBook).toHaveBeenCalledWith({ chip: 'all' });
    const eventsArgs = mockUseHomeEvents.mock.calls.at(-1)[0];
    expect(eventsArgs.chip).toBe('all');
    expect(eventsArgs.people.map((p) => p.id)).toEqual(['me', 'p-1']);
    expect(mockUseHomeTimeline.mock.calls.at(-1)[0]).toEqual(['me', 'p-1']);

    const props = list()[0].props;
    expect(props.timeline).toBe(timeline);
    expect(props.events).toBe(evts.events);
    expect(props.eventsFailed).toBe(false);
    expect(props.relationOf).toBe(relationOf);
    expect(props.navigation).toBe(navigation);
    expect(props.peopleNote).toBeFalsy();
    expect(props.emptyText).toBe('No memories or events yet.');
  });

  it('events that fail: the list shows "Couldn\'t load events" with Try again, memories stay', async () => {
    const retry = jest.fn();
    mockUseHomeEvents.mockReturnValue(eventsResult({ status: 'failed', events: [], retry }));
    await mount();
    const props = list()[0].props;
    expect(props.eventsFailed).toBe(true);
    props.onRetryEvents();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('more than 50 people: today\'s 50-people note above the list (FR-014)', async () => {
    mockUseHomeBook.mockReturnValue(readyBook({ capped: true }));
    await mount();
    expect(list()[0].props.peopleNote).toBe('Showing you, your family and your first friends — 50 people');
  });

  it('people that cannot be read: "Couldn\'t load your family and friends" with Try again, no list', async () => {
    const retry = jest.fn();
    mockUseHomeBook.mockReturnValue({ status: 'failed', failure: 'connections', people: [], capped: false, relationOf, retry });
    await mount();
    expect(list()).toHaveLength(0);
    expect(texts()).toContain("Couldn't load your family and friends");
    const button = tree.root.findByProps({ testID: 'new-home-people-retry' });
    expect(button.props.accessibilityRole).toBe('button');
    await act(async () => { button.props.onPress(); });
    expect(retry).toHaveBeenCalledTimes(1);
    // Header and tabs are drawn at once whatever the state.
    expect(tree.root.findAllByType(NewHeader)).toHaveLength(1);
    expect(tree.root.findAllByType(UnderlineTabs)).toHaveLength(1);
  });

  it('while people load: a spinner, header and tabs at once, no list', async () => {
    mockUseHomeBook.mockReturnValue({ status: 'loading', failure: null, people: [], capped: false, relationOf, retry: jest.fn() });
    await mount();
    expect(list()).toHaveLength(0);
    expect(byTestID('new-home-loading')).toHaveLength(1);
    expect(tree.root.findAllByType(UnderlineTabs)).toHaveLength(1);
  });

  it('nobody in the chip: today\'s empty line, no list', async () => {
    mockUseHomeBook.mockReturnValue(readyBook({ people: [] }));
    await mount();
    expect(list()).toHaveLength(0);
    expect(texts()).toContain('No memories or events yet.');
  });
});

describe('coming back to Home (FR-013)', () => {
  it('the first focus reads nothing again; every later one re-reads people and events', async () => {
    const book = readyBook();
    const evts = eventsResult();
    mockUseHomeBook.mockReturnValue(book);
    mockUseHomeEvents.mockReturnValue(evts);
    await mount();
    expect(book.retry).not.toHaveBeenCalled();
    expect(evts.retry).not.toHaveBeenCalled();

    await act(async () => { mockFocusers.forEach((f) => f()); });
    expect(book.retry).toHaveBeenCalledTimes(1);
    expect(evts.retry).toHaveBeenCalledTimes(1);

    await act(async () => { mockFocusers.forEach((f) => f()); });
    expect(book.retry).toHaveBeenCalledTimes(2);
    expect(evts.retry).toHaveBeenCalledTimes(2);
  });

  it('a re-render with the same functions does not re-read (no retry storm)', async () => {
    const book = readyBook();
    const evts = eventsResult();
    mockUseHomeBook.mockReturnValue(book);
    mockUseHomeEvents.mockReturnValue(evts);
    await mount();
    await act(async () => { tree.update(<NewHomeScreen navigation={navigation} route={{ name: 'HomeMain' }} />); });
    expect(book.retry).not.toHaveBeenCalled();
    expect(evts.retry).not.toHaveBeenCalled();
  });

  it('while people re-read on focus, the list and its people stay (newest memories refresh in place)', async () => {
    const book = readyBook();
    mockUseHomeBook.mockReturnValue(book);
    await mount();
    expect(list()).toHaveLength(1);

    mockUseHomeBook.mockReturnValue({ status: 'loading', failure: null, people: [], capped: false, relationOf, retry: book.retry });
    await act(async () => { mockFocusers.forEach((f) => f()); });
    expect(list()).toHaveLength(1);
    expect(mockUseHomeTimeline.mock.calls.at(-1)[0]).toEqual(['me', 'p-1']);
    expect(mockUseHomeEvents.mock.calls.at(-1)[0].people.map((p) => p.id)).toEqual(['me', 'p-1']);
    expect(byTestID('new-home-loading')).toHaveLength(0);
  });
});

describe('the Filter button and panel (T013: FR-002, FR-015, FR-016, FR-021, FR-038, FR-044)', () => {
  const { FilterSheet } = require('../FilterSheet');
  const { FilterIcon } = require('../icons');
  const tabsProps = () => tree.root.findByType(UnderlineTabs).props;
  const sheet = () => tree.root.findByType(FilterSheet).props;

  it('the tab row carries a "Filter" button on For You only, not active at first', async () => {
    await mount();
    const { trailing } = tabsProps();
    expect(trailing.label).toBe('Filter');
    expect(trailing.active).toBe(false);
    expect(typeof trailing.onPress).toBe('function');
    // The three-lines icon, drawn by the frame's round button in the tab row.
    const tabRow = tree.root.findByType(UnderlineTabs);
    expect(tabRow.findAllByType(FilterIcon)).toHaveLength(1);
    // The frame's round button: accessible name and 44 touch area (FR-044).
    const button = pressable('round-icon-button');
    expect(button.props.accessibilityLabel).toBe('Filter');
    expect(button.props.hitSlop).toEqual({ top: 6, bottom: 6, left: 6, right: 6 });

    await press('underline-tab-suggestions');
    expect(tabsProps().trailing).toBeUndefined();
    await press('underline-tab-towrite');
    expect(tabsProps().trailing).toBeUndefined();
    await press('underline-tab-foryou');
    expect(tabsProps().trailing.label).toBe('Filter');
  });

  it('the panel is closed at first and opens from the Filter button with the current option', async () => {
    await mount();
    expect(sheet().visible).toBe(false);
    await act(async () => { tabsProps().trailing.onPress(); });
    expect(sheet().visible).toBe(true);
    expect(sheet().option).toBe('everyone');
    expect(sheet().chosenCount).toBe(0);
  });

  it.each([['family', 'family'], ['friends', 'friends'], ['favorites', 'favorites']])(
    'picking %s applies it on today\'s chip and closes; the Filter button is filled',
    async (option, chip) => {
      await mount();
      await act(async () => { tabsProps().trailing.onPress(); });
      await act(async () => { sheet().onPick(option); });
      expect(sheet().visible).toBe(false);
      expect(sheet().option).toBe(option);
      expect(mockUseHomeBook).toHaveBeenLastCalledWith({ chip });
      expect(mockUseHomeEvents.mock.calls.at(-1)[0].chip).toBe(chip);
      expect(tabsProps().trailing.active).toBe(true);
    },
  );

  it('picking Everyone again turns the Filter button back to plain', async () => {
    await mount();
    await act(async () => { tabsProps().trailing.onPress(); });
    await act(async () => { sheet().onPick('family'); });
    await act(async () => { tabsProps().trailing.onPress(); });
    await act(async () => { sheet().onPick('everyone'); });
    expect(mockUseHomeBook).toHaveBeenLastCalledWith({ chip: 'all' });
    expect(tabsProps().trailing.active).toBe(false);
  });

  it('the dim or Android Back (onClose) closes without changing the option', async () => {
    await mount();
    await act(async () => { tabsProps().trailing.onPress(); });
    await act(async () => { sheet().onClose(); });
    expect(sheet().visible).toBe(false);
    expect(sheet().option).toBe('everyone');
    expect(mockUseHomeBook).toHaveBeenLastCalledWith({ chip: 'all' });
  });

  it('the option is kept across the three tabs', async () => {
    await mount();
    await act(async () => { tabsProps().trailing.onPress(); });
    await act(async () => { sheet().onPick('friends'); });
    await press('underline-tab-towrite');
    await press('underline-tab-foryou');
    expect(tabsProps().trailing.active).toBe(true);
    expect(mockUseHomeBook).toHaveBeenLastCalledWith({ chip: 'friends' });
  });

  it('Choose people makes the same panel tall; its back arrow returns to the options (T014)', async () => {
    await mount();
    await act(async () => { tabsProps().trailing.onPress(); });
    expect(sheet().choosing).toBe(false);
    await act(async () => { sheet().onChoosePeople(); });
    expect(sheet().visible).toBe(true);
    expect(sheet().choosing).toBe(true);
    expect(sheet().chosen).toEqual([]);
    expect(sheet().option).toBe('everyone');
    await act(async () => { sheet().onBack(); });
    expect(sheet().visible).toBe(true);
    expect(sheet().choosing).toBe(false);
  });

  it('the bottom button sets chosen and closes; the Filter button fills; the next open starts from it (FR-019)', async () => {
    await mount();
    await act(async () => { tabsProps().trailing.onPress(); });
    await act(async () => { sheet().onChoosePeople(); });
    await act(async () => { sheet().onApplyChosen(['p-1', 'p-2']); });
    expect(sheet().visible).toBe(false);
    expect(sheet().chosen).toEqual(['p-1', 'p-2']);
    expect(sheet().chosenCount).toBe(2);
    expect(sheet().option).toBe('everyone');
    expect(tabsProps().trailing.active).toBe(true);
    await act(async () => { tabsProps().trailing.onPress(); });
    await act(async () => { sheet().onChoosePeople(); });
    expect(sheet().chosen).toEqual(['p-1', 'p-2']);
    // "Show everyone" (nobody) applies an empty choice and the button is plain again.
    await act(async () => { sheet().onApplyChosen([]); });
    expect(sheet().chosenCount).toBe(0);
    expect(tabsProps().trailing.active).toBe(false);
  });

  it('closing Choose people by the dim or Android Back keeps the previous choice (FR-019, US2-3)', async () => {
    await mount();
    await act(async () => { tabsProps().trailing.onPress(); });
    await act(async () => { sheet().onChoosePeople(); });
    await act(async () => { sheet().onApplyChosen(['p-1']); });
    await act(async () => { tabsProps().trailing.onPress(); });
    await act(async () => { sheet().onChoosePeople(); });
    await act(async () => { sheet().onClose(); });
    expect(sheet().visible).toBe(false);
    expect(sheet().chosen).toEqual(['p-1']);
    // Reopening the Filter starts at the options, not the grid.
    await act(async () => { tabsProps().trailing.onPress(); });
    expect(sheet().choosing).toBe(false);
  });
});

describe('applying the filter (T015: FR-016, FR-020 to FR-022, FR-035, FR-038; US2-1, US2-2)', () => {
  const { FilterSheet } = require('../FilterSheet');
  const { Tags } = require('../Tags');
  const tabsProps = () => tree.root.findByType(UnderlineTabs).props;
  const sheet = () => tree.root.findByType(FilterSheet).props;
  const timelineIds = () => mockUseHomeTimeline.mock.calls.at(-1)[0];
  const eventsArgs = () => mockUseHomeEvents.mock.calls.at(-1)[0];
  const tagTexts = () => tree.root.findAllByType(Tags).flatMap((t) => t.findAllByType(Text))
    .map((t) => [].concat(t.props.children).join(''));
  const flush = () => act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); });
  const pick = async (option) => {
    await act(async () => { tabsProps().trailing.onPress(); });
    await act(async () => { sheet().onPick(option); });
  };
  const choose = async (ids, names = {}) => {
    await act(async () => { tabsProps().trailing.onPress(); });
    await act(async () => { sheet().onChoosePeople(); });
    await act(async () => { sheet().onApplyChosen(ids, names); });
    await flush();
  };

  it('nobody chosen: the option people\'s memories, no connections read by the screen, no tags', async () => {
    await mount();
    expect(timelineIds()).toEqual(['me', 'p-1']);
    expect(mockGetConnections).not.toHaveBeenCalled();
    expect(tree.root.findAllByType(Tags)).toHaveLength(1);
    expect(tagTexts()).toEqual([]);
  });

  it('two people chosen: only their memories; events stay the option\'s; tag "Sarah, Priya ✕" (US2-2)', async () => {
    await mount();
    await choose(['p-1', 'p-3'], { 'p-1': 'Sarah', 'p-3': 'Priya' });
    expect(mockGetConnections).toHaveBeenCalledWith('tok');
    expect(timelineIds()).toEqual(['p-1', 'p-3']);
    expect(eventsArgs().chip).toBe('all');
    expect(eventsArgs().people.map((p) => p.id)).toEqual(['me', 'p-1']);
    expect(list()).toHaveLength(1);
    expect(list()[0].props.events).toEqual(eventsResult().events);
    expect(tagTexts()).toEqual(['Sarah, Priya ✕']);
    expect(tabsProps().trailing.active).toBe(true);
  });

  it('three chosen: the tag reads "3 people ✕"', async () => {
    await mount();
    await choose(['p-1', 'p-2', 'p-3']);
    expect(tagTexts()).toEqual(['3 people ✕']);
  });

  it('the people tag uses the names handed back, kept when the next choice comes without them', async () => {
    await mount();
    await choose(['p-1'], { 'p-1': 'Sarah' });
    expect(tagTexts()).toEqual(['Sarah ✕']);
    await choose(['p-1', 'p-2'], { 'p-2': 'Mahmoud' });
    expect(tagTexts()).toEqual(['Sarah, Mahmoud ✕']);
    expect(tagTexts().join()).not.toContain('Unknown');
  });

  it('a chosen person past the first 50 still shows (the option\'s uncapped set)', async () => {
    const family = Array.from({ length: 60 }, (_, i) => `f-${i}`);
    mockGetConnections.mockResolvedValue({ self: 'me', family, friends: [], past: [] });
    await mount();
    await choose(['f-59', 'me']);
    expect(timelineIds()).toEqual(['f-59']);
  });

  it('only chosen people who also pass the option (FR-020)', async () => {
    mockUseHomeBook.mockImplementation(({ chip }) => readyBook({ people: people(...(chip === 'family' ? ['p-1', 'p-2'] : ['me', 'p-1'])) }));
    await mount();
    await pick('family');
    await choose(['p-1', 'p-3'], { 'p-1': 'Sarah', 'p-3': 'Priya' });
    expect(timelineIds()).toEqual(['p-1']);
    expect(eventsArgs().chip).toBe('family');
    expect(eventsArgs().people.map((p) => p.id)).toEqual(['p-1', 'p-2']);
    expect(tagTexts()).toEqual(['Family ✕', 'Sarah, Priya ✕']);
  });

  it('Favorites with people chosen reads the favourites too', async () => {
    mockGetFavourites.mockResolvedValue(['p-3']);
    await mount();
    await pick('favorites');
    await choose(['p-1', 'p-3']);
    expect(mockGetFavourites).toHaveBeenCalledWith('tok');
    expect(timelineIds()).toEqual(['p-3']);
  });

  it('nobody chosen passes the option: "Nothing from the people you chose", no calendar read, events stay', async () => {
    await mount();
    await pick('family');
    await choose(['p-3'], { 'p-3': 'Priya' });
    expect(timelineIds()).toEqual([]);
    expect(texts()).toContain('Nothing from the people you chose');
    expect(list()).toHaveLength(1);
    expect(list()[0].props.events).toEqual(eventsResult().events);
    expect(list()[0].props.emptyText).toBeFalsy();
  });

  it('chosen people with no memories: "Nothing from the people you chose" (FR-035)', async () => {
    await mount();
    await choose(['p-1']);
    expect(timelineIds()).toEqual(['p-1']);
    expect(texts()).toContain('Nothing from the people you chose');
    mockUseHomeTimeline.mockReturnValue({ ...timeline, entries: [{ serverId: 's-1' }] });
    await act(async () => { tree.update(<NewHomeScreen navigation={navigation} route={{ name: 'HomeMain' }} />); });
    expect(texts()).not.toContain('Nothing from the people you chose');
  });

  it('while the chosen people\'s set is read: a spinner and no memories read', async () => {
    mockGetConnections.mockReturnValue(new Promise(() => {}));
    await mount();
    await choose(['p-1'], { 'p-1': 'Sarah' });
    expect(byTestID('new-home-loading')).toHaveLength(1);
    expect(list()).toHaveLength(0);
    expect(timelineIds()).toEqual([]);
    // The tags are drawn at once, so the choice can be removed whatever is loading.
    expect(tagTexts()).toEqual(['Sarah ✕']);
  });

  it('the chosen people\'s set that cannot be read: "Couldn\'t load your family and friends", Try again reads again', async () => {
    mockGetConnections.mockRejectedValue(new Error('down'));
    await mount();
    await choose(['p-1'], { 'p-1': 'Sarah' });
    expect(list()).toHaveLength(0);
    expect(timelineIds()).toEqual([]);
    expect(texts()).toContain("Couldn't load your family and friends");
    mockGetConnections.mockResolvedValue(CONNECTIONS);
    const reads = mockGetConnections.mock.calls.length;
    await press('new-home-people-retry');
    await flush();
    expect(mockGetConnections).toHaveBeenCalledTimes(reads + 1);
    expect(timelineIds()).toEqual(['p-1']);
    expect(list()).toHaveLength(1);
  });

  it('coming back to Home re-reads the chosen people\'s set, keeping the list meanwhile', async () => {
    await mount();
    await choose(['p-1']);
    const reads = mockGetConnections.mock.calls.length;
    mockGetConnections.mockReturnValue(new Promise(() => {}));
    await act(async () => { mockFocusers.forEach((f) => f()); });
    expect(mockGetConnections).toHaveBeenCalledTimes(reads + 1);
    expect(list()).toHaveLength(1);
    expect(timelineIds()).toEqual(['p-1']);
  });

  it('switching away from Favorites with people chosen reads nothing again (the favourites are kept)', async () => {
    mockGetFavourites.mockResolvedValue(['p-1', 'p-3']);
    await mount();
    await pick('favorites');
    await choose(['p-1', 'p-3']);
    expect(timelineIds()).toEqual(['p-1', 'p-3']);
    const connections = mockGetConnections.mock.calls.length;
    const favourites = mockGetFavourites.mock.calls.length;
    await pick('family');
    await flush();
    expect(mockGetConnections).toHaveBeenCalledTimes(connections);
    expect(mockGetFavourites).toHaveBeenCalledTimes(favourites);
    expect(timelineIds()).toEqual(['p-1']);
  });

  describe("the timeline's state from before the people changed is never drawn (fails closed)", () => {
    /**
     * Stands in for the real hook's timing: its state belongs to the ids it last settled for, and a
     * new list of ids only turns it to loading in its effect, after the render that brought them.
     * `forKey` marks whose state it is. The list probe records every timeline it is handed, so a
     * single stale frame (the one the phone would paint) is caught, not only the settled one. The
     * "Nothing from the people you chose" line is only ever drawn beside the list, in the same frame.
     */
    const statefulTimeline = (answer) => (ids) => {
      const ReactLib = require('react');
      const key = ids.join(',');
      const [state, setState] = ReactLib.useState(() => answer(key));
      ReactLib.useEffect(() => { setState(answer(key)); }, [key]);
      return { ...timeline, ...state };
    };
    const ready = (key, entries = []) => ({ forKey: key, status: 'ready', entries, hasOlder: false });
    const loading = (key) => ({ forKey: key, status: 'loading', entries: [], hasOlder: false });
    const listKeysSince = (from) => mockListRenders.slice(from).map((t) => t.forKey);

    it('first apply: no "Nothing from the people you chose", no old list, while their memories load', async () => {
      // While the set is read the screen asks for nobody, which settles ready-empty, as the real hook does.
      let resolveSet;
      mockGetConnections.mockReturnValue(new Promise((r) => { resolveSet = r; }));
      mockUseHomeTimeline.mockImplementation(statefulTimeline((key) => {
        if (key === 'me,p-1') return ready(key, [{ serverId: 's-1' }]);
        if (key === '') return ready(key);
        return loading(key);
      }));
      await mount();
      await choose(['p-1']);
      expect(timelineIds()).toEqual([]);
      const from = mockListRenders.length;
      await act(async () => { resolveSet(CONNECTIONS); });
      await flush();
      expect(timelineIds()).toEqual(['p-1']);
      expect(listKeysSince(from).filter((k) => k !== 'p-1')).toEqual([]);
      expect(texts()).not.toContain('Nothing from the people you chose');
      // Settled on the chosen people: their timeline, still loading (the list draws its spinner).
      expect(list()[0].props.timeline.forKey).toBe('p-1');
      expect(list()[0].props.timeline.status).toBe('loading');
    });

    it("changing the choice while ready never draws the previous people's list", async () => {
      mockUseHomeTimeline.mockImplementation(statefulTimeline((key) => (
        key === 'p-1,p-3' ? ready(key, [{ serverId: 's-1' }, { serverId: 's-3' }]) : loading(key))));
      await mount();
      await choose(['p-1', 'p-3']);
      expect(list()[0].props.timeline.forKey).toBe('p-1,p-3');
      await act(async () => { tabsProps().trailing.onPress(); });
      await act(async () => { sheet().onChoosePeople(); });
      const from = mockListRenders.length;
      await act(async () => { sheet().onApplyChosen(['p-1'], {}); });
      await flush();
      expect(timelineIds()).toEqual(['p-1']);
      expect(listKeysSince(from).filter((k) => k !== 'p-1')).toEqual([]);
      expect(list()[0].props.timeline.forKey).toBe('p-1');
    });
  });

  it('tapping the option tag goes back to Everyone; tapping the people tag clears the choice', async () => {
    await mount();
    await pick('friends');
    await choose(['p-3'], { 'p-3': 'Priya' });
    expect(tagTexts()).toEqual(['Friends ✕', 'Priya ✕']);
    await press('home-tag-option');
    expect(mockUseHomeBook).toHaveBeenLastCalledWith({ chip: 'all' });
    expect(tagTexts()).toEqual(['Priya ✕']);
    expect(sheet().option).toBe('everyone');
    await press('home-tag-people');
    expect(tagTexts()).toEqual([]);
    expect(sheet().chosen).toEqual([]);
    expect(timelineIds()).toEqual(['me', 'p-1']);
    expect(tabsProps().trailing.active).toBe(false);
  });

  it('tags show on For You only', async () => {
    await mount();
    await pick('family');
    expect(tree.root.findAllByType(Tags)).toHaveLength(1);
    await press('underline-tab-suggestions');
    expect(tree.root.findAllByType(Tags)).toHaveLength(0);
    await press('underline-tab-towrite');
    expect(tree.root.findAllByType(Tags)).toHaveLength(0);
  });

  it('tags sit above the list, under the answered note', async () => {
    await mount();
    await pick('family');
    const order = tree.root.findAll((n) => [MemoryAnsweredNote, Tags, ForYouList].includes(n.type)).map((n) => n.type);
    expect(order).toEqual([MemoryAnsweredNote, Tags, ForYouList]);
  });

  it('filter and choice are kept across the three tabs (FR-022)', async () => {
    await mount();
    await pick('family');
    await choose(['p-1'], { 'p-1': 'Sarah' });
    await press('underline-tab-suggestions');
    await press('underline-tab-towrite');
    await press('underline-tab-foryou');
    expect(tagTexts()).toEqual(['Family ✕', 'Sarah ✕']);
    expect(timelineIds()).toEqual(['p-1']);
    expect(mockUseHomeBook).toHaveBeenLastCalledWith({ chip: 'family' });
  });

  it('and are not saved: a new Home starts at Everyone with nobody chosen (FR-022)', async () => {
    await mount();
    await pick('family');
    await choose(['p-1'], { 'p-1': 'Sarah' });
    act(() => tree.unmount());
    await mount();
    expect(tagTexts()).toEqual([]);
    expect(mockUseHomeBook).toHaveBeenLastCalledWith({ chip: 'all' });
    expect(tabsProps().trailing.active).toBe(false);
  });
});

describe('people that fail are never shown again from before (T015 carried fix, fails closed)', () => {
  it('after a failure, Try again shows a spinner, not the old people', async () => {
    const book = readyBook();
    mockUseHomeBook.mockReturnValue(book);
    await mount();
    expect(list()).toHaveLength(1);

    mockUseHomeBook.mockReturnValue({ status: 'failed', failure: 'connections', people: [], capped: false, relationOf, retry: book.retry });
    await act(async () => { mockFocusers.forEach((f) => f()); });
    expect(list()).toHaveLength(0);
    expect(texts()).toContain("Couldn't load your family and friends");

    mockUseHomeBook.mockReturnValue({ status: 'loading', failure: null, people: [], capped: false, relationOf, retry: book.retry });
    await press('new-home-people-retry');
    expect(book.retry).toHaveBeenCalled();
    await act(async () => { tree.update(<NewHomeScreen navigation={navigation} route={{ name: 'HomeMain' }} />); });
    expect(list()).toHaveLength(0);
    expect(byTestID('new-home-loading')).toHaveLength(1);
    expect(mockUseHomeTimeline.mock.calls.at(-1)[0]).toEqual([]);
  });
});

describe('the To write tab (T020: FR-002, FR-029, FR-032; US3-3)', () => {
  /** Every 'focus' listener added on the navigation; calling them is "Home took focus again". */
  let focusListeners;
  beforeEach(() => {
    focusListeners = new Set();
    navigation.addListener.mockImplementation((event, fn) => {
      if (event === 'focus') focusListeners.add(fn);
      return () => focusListeners.delete(fn);
    });
  });
  afterEach(() => { navigation.addListener.mockReset().mockImplementation(() => () => {}); });
  const backlogOf = (count) => ({ places: [], skipped: [], count });
  const toWriteBadge = () => byTestID('underline-tab-badge-text-towrite').map((n) => n.props.children);
  const refocus = async () => { await act(async () => { [...focusListeners].forEach((fn) => fn()); }); };

  it('the To write tab carries the backlog count as its badge, on every tab', async () => {
    mockGetStoryBacklog.mockResolvedValue(backlogOf(7));
    await mount();
    expect(toWriteBadge()).toEqual(['7']);
    await press('underline-tab-towrite');
    expect(toWriteBadge()).toEqual(['7']);
  });

  it('no To write badge while the list is unknown, after a failed read, or for nothing waiting', async () => {
    mockGetStoryBacklog.mockReturnValue(new Promise(() => {}));
    await mount();
    expect(byTestID('underline-tab-badge-towrite')).toHaveLength(0);
    act(() => tree.unmount());

    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockGetStoryBacklog.mockRejectedValue(new Error('offline'));
    await mount();
    expect(byTestID('underline-tab-badge-towrite')).toHaveLength(0);
    warn.mockRestore();
    act(() => tree.unmount());

    mockGetStoryBacklog.mockResolvedValue(backlogOf(0));
    await mount();
    expect(byTestID('underline-tab-badge-towrite')).toHaveLength(0);
  });

  it('draws the shared list with returnTo "Home" and the same backlog the badge reads (one read)', async () => {
    mockGetStoryBacklog.mockResolvedValue(backlogOf(3));
    await mount();
    await press('underline-tab-towrite');
    const lists = tree.root.findAllByType(ToWriteList);
    expect(lists).toHaveLength(1);
    expect(lists[0].props.returnTo).toBe('Home');
    expect(lists[0].props.navigation).toBe(navigation);
    expect(lists[0].props.backlog).toEqual(expect.objectContaining({ status: 'ready', count: 3 }));
    expect(lists[0].props.backlog.data).toEqual(backlogOf(3));
    expect(mockGetStoryBacklog).toHaveBeenCalledTimes(1);
    expect(list()).toHaveLength(0);
  });

  it('stays mounted (hidden) while another tab shows, so its open cards are kept (FR-032)', async () => {
    await mount();
    await press('underline-tab-towrite');
    expect(mockToWriteMounts).toHaveLength(1);
    await press('underline-tab-foryou');
    const hidden = tree.root.findAllByType(ToWriteList);
    expect(hidden).toHaveLength(1);
    expect(byTestID('new-home-towrite')[0].props.style).toEqual(expect.objectContaining({ display: 'none' }));
    expect(list()).toHaveLength(1);
    await press('underline-tab-suggestions');
    await press('underline-tab-towrite');
    expect(byTestID('new-home-towrite')[0].props.style).not.toEqual(expect.objectContaining({ display: 'none' }));
    // Still the first list: never unmounted and mounted again.
    expect(mockToWriteMounts).toHaveLength(1);
  });

  it('coming back from writing re-reads: the list and the badge show the list as it is now (FR-029, US3-3)', async () => {
    mockGetStoryBacklog.mockResolvedValue(backlogOf(5));
    await mount();
    await refocus(); // Home arriving: the mount read covers it, no second read
    expect(mockGetStoryBacklog).toHaveBeenCalledTimes(1);
    await press('underline-tab-towrite');
    expect(toWriteBadge()).toEqual(['5']);

    mockGetStoryBacklog.mockResolvedValue(backlogOf(4));
    await refocus();
    expect(mockGetStoryBacklog).toHaveBeenCalledTimes(2);
    expect(toWriteBadge()).toEqual(['4']);
    expect(tree.root.findByType(ToWriteList).props.backlog.count).toBe(4);
    expect(tree.root.findByType(UnderlineTabs).props.activeId).toBe('towrite');
    expect(mockToWriteMounts).toHaveLength(1);

    mockGetStoryBacklog.mockResolvedValue(backlogOf(0));
    await refocus();
    expect(byTestID('underline-tab-badge-towrite')).toHaveLength(0);
  });
});

describe('the Suggestions tab (T022: FR-023; US4-1)', () => {
  const { HOME_SUGGESTIONS_OFF_TEXT } = require('../../../components/home/homeScreenWording');
  const { memoryAnswerParams } = require('../../../utils/memoryAnswerParams');
  const { senderNameOf } = require('../../../components/requests/invitationShare');
  const view = () => tree.root.findAllByType(SuggestionsView);

  it('draws today\'s SuggestionsView, in the New colours, on Suggestions only', async () => {
    let panel;
    const Probe = () => { panel = useFrameColours().panel; return null; };
    let probe;
    await act(async () => { probe = renderer.create(<Probe />); });
    act(() => probe.unmount());
    await mount();
    expect(view()).toHaveLength(0);
    await press('underline-tab-suggestions');
    expect(view()).toHaveLength(1);
    const props = view()[0].props;
    expect(props.accessToken).toBe('tok');
    expect(props.senderName).toBe(senderNameOf({ id: 'me', name: 'Nadia Sample', avatarUrl: 'https://pic/me.jpg' }));
    expect(props.colours).toEqual(panel);
    expect(list()).toHaveLength(0);
    expect(tree.root.findAllByType(ToWriteList)).toHaveLength(0);
  });

  it('passes today\'s callbacks: add a detail → Profile, see all → Requests, answer → PlaceMemory', async () => {
    await mount();
    await press('underline-tab-suggestions');
    const props = view()[0].props;
    act(() => props.onAddDetail());
    expect(navigation.navigate).toHaveBeenLastCalledWith('Profile');
    act(() => props.onSeeAll());
    expect(navigation.navigate).toHaveBeenLastCalledWith('Requests');
    const item = { id: 'q-1', kind: 'question', placeId: 'pl-1', fromAccountId: 'u-2', fromName: 'Rana' };
    act(() => props.onAnswerQuestion(item));
    expect(navigation.navigate).toHaveBeenLastCalledWith('PlaceMemory', memoryAnswerParams(item));
  });

  it('the off content is today\'s coming-soon line, in the New colours', async () => {
    await mount();
    await press('underline-tab-suggestions');
    let off;
    act(() => { off = renderer.create(view()[0].props.offContent); });
    const line = off.root.findByType(Text);
    expect(line.props.children).toBe(HOME_SUGGESTIONS_OFF_TEXT);
    expect(line.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ color: expect.any(String) })]));
    act(() => off.unmount());
  });

  it('like today\'s Home, it is not kept while another tab shows: back on Suggestions it starts again', async () => {
    await mount();
    await press('underline-tab-suggestions');
    expect(mockSuggestionsMounts).toHaveLength(1);
    await press('underline-tab-foryou');
    expect(view()).toHaveLength(0);
    await press('underline-tab-towrite');
    expect(view()).toHaveLength(0);
    await press('underline-tab-suggestions');
    expect(view()).toHaveLength(1);
    expect(mockSuggestionsMounts).toHaveLength(2);
  });
});

describe('the sharing chip opens "Who can see it?" (110 T005: FR-004, FR-018; US1-3; research R4)', () => {
  /** An own memory as Home's feed adapts it: `localId` and `serverId` are both the server's id. */
  const homeMemory = { serverId: 's-1', localId: 's-1', userId: 'me', visibility: 'family', sharedWith: null };
  /** The phone's own row for it: its own local id, the server's id in its own column. */
  const row = { localId: 'local-1', serverId: 's-1', userId: 'me', visibility: 'family', sharedWith: null };
  const update = jest.fn();
  const refresh = jest.fn();
  let alertSpy;

  beforeEach(() => {
    update.mockReset();
    refresh.mockReset();
    mockUseHomeTimeline.mockReset().mockReturnValue({ ...timeline, entries: [homeMemory], update, refresh });
    mockGetEntryByLocalId.mockReset().mockResolvedValue(null);
    mockGetEntryByServerId.mockReset().mockResolvedValue(row);
    mockOpenMemoryToWrite.mockReset().mockRejectedValue(new Error('not expected'));
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => alertSpy.mockRestore());

  const flow = () => tree.root.findAllByType(ChangeAudienceFlow);
  const tapChip = async (entry = homeMemory) => {
    await act(async () => { list()[0].props.onChangeAudience(entry); });
  };

  it('mounts the flow once, closed, and hands onChangeAudience to the list', async () => {
    await mount();
    expect(flow()).toHaveLength(1);
    expect(flow()[0].props.visible).toBe(false);
    expect(typeof list()[0].props.onChangeAudience).toBe('function');
  });

  it('a chip tap opens the flow with that memory, as the phone holds it (its own local id)', async () => {
    await mount();
    await tapChip();
    expect(mockGetEntryByServerId).toHaveBeenCalledWith('s-1');
    expect(flow()[0].props.visible).toBe(true);
    expect(flow()[0].props.entry).toBe(row);
  });

  it('done: the Journal\'s confirmation, and the memory\'s chip changes in the Home list', async () => {
    await mount();
    await tapChip();
    const changed = { ...row, visibility: 'custom', sharedWith: ['a', 'b', 'c', 'd', 'e'], pendingAudienceKind: null };
    await act(async () => { await flow()[0].props.onDone({ entry: changed, peopleCount: 5, countUnknown: false }); });
    expect(flow()[0].props.visible).toBe(false);
    expect(alertSpy).toHaveBeenCalledWith('Who can see it is changed', 'Who can see this memory is changed.');
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith('s-1', {
      visibility: 'custom', sharedWith: ['a', 'b', 'c', 'd', 'e'], pendingAudienceKind: null,
    });
  });

  it('done with the count not yet known: the Journal\'s other confirmation line', async () => {
    await mount();
    await tapChip();
    await act(async () => { await flow()[0].props.onDone({ entry: { ...row, visibility: 'friends' }, peopleCount: null, countUnknown: true }); });
    expect(alertSpy).toHaveBeenCalledWith(
      'Who can see it is changed', 'It was changed. Who can see it will show once it is confirmed.',
    );
    expect(update).toHaveBeenCalledWith('s-1', expect.objectContaining({ visibility: 'friends' }));
  });

  it('cancel closes the flow and changes nothing', async () => {
    await mount();
    await tapChip();
    await act(async () => { flow()[0].props.onClose(); });
    expect(flow()[0].props.visible).toBe(false);
    expect(update).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('a failed change says nothing changed, as the Journal does, and changes nothing', async () => {
    await mount();
    await tapChip();
    await act(async () => { flow()[0].props.onError('offline'); });
    expect(flow()[0].props.visible).toBe(false);
    expect(alertSpy).toHaveBeenCalledWith(
      "Couldn't change who can see it",
      'Changing who can see a memory needs a connection. Nothing was changed.',
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('done with the count not yet known also re-reads the list, so the chip does not stay on the old word', async () => {
    await mount();
    await tapChip();
    await act(async () => { await flow()[0].props.onDone({ entry: { ...row, visibility: 'custom', sharedWith: [] }, peopleCount: null, countUnknown: true }); });
    expect(update).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('done with a known count does not re-read the list', async () => {
    await mount();
    await tapChip();
    await act(async () => { await flow()[0].props.onDone({ entry: { ...row, visibility: 'friends' }, peopleCount: 3, countUnknown: false }); });
    expect(refresh).not.toHaveBeenCalled();
  });

  it('done with no memory in the answer re-reads the list instead of patching it', async () => {
    await mount();
    await tapChip();
    await act(async () => { await flow()[0].props.onDone({ peopleCount: null, countUnknown: false }); });
    expect(update).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(alertSpy).toHaveBeenCalledWith('Who can see it is changed', 'Who can see this memory is changed.');
  });

  it('a memory the phone holds no row for is fetched and stored from its server id, then the flow opens with it', async () => {
    mockGetEntryByServerId.mockResolvedValue(null);
    const stored = { ...row, localId: 'local-new' };
    mockOpenMemoryToWrite.mockReset().mockResolvedValue(stored);
    await mount();
    await tapChip();
    expect(mockOpenMemoryToWrite).toHaveBeenCalledWith('s-1');
    expect(flow()[0].props.visible).toBe(true);
    expect(flow()[0].props.entry).toBe(stored);
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('a memory that cannot be fetched either: the flow stays closed with the "hasn\'t finished syncing" line', async () => {
    mockGetEntryByServerId.mockResolvedValue(null);
    mockOpenMemoryToWrite.mockReset().mockRejectedValue(new Error('offline'));
    await mount();
    await tapChip();
    expect(flow()[0].props.visible).toBe(false);
    expect(alertSpy).toHaveBeenCalledWith(
      "Couldn't change who can see it",
      "This memory hasn't finished syncing to this phone yet, so who can see it can't be changed here. " +
        'Please try again once it has.',
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('a look-up that fails outright: the flow stays closed with the general "nothing was changed" line', async () => {
    mockGetEntryByServerId.mockRejectedValue(new Error('db closed'));
    await mount();
    await tapChip();
    expect(flow()[0].props.visible).toBe(false);
    expect(mockOpenMemoryToWrite).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith(
      "Couldn't change who can see it", 'Could not change who can see this memory. Nothing was changed.',
    );
  });

  it('only the latest tap opens the flow: a slower fetch for an earlier tap is dropped', async () => {
    let finishFirst;
    mockGetEntryByServerId.mockImplementation((id) => (id === 's-old'
      ? new Promise((resolve) => { finishFirst = resolve; })
      : Promise.resolve(row)));
    await mount();
    act(() => { list()[0].props.onChangeAudience({ serverId: 's-old', localId: 's-old', userId: 'me' }); });
    await tapChip();
    expect(flow()[0].props.entry).toBe(row);
    await act(async () => { finishFirst({ ...row, localId: 'local-old', serverId: 's-old' }); });
    expect(flow()[0].props.entry).toBe(row);
  });

  it('no pop-up other than the agreed sheet: the Filter panel stays closed and nothing else opens (FR-018)', async () => {
    await mount();
    await tapChip();
    expect(tree.root.findByType(FilterSheet).props.visible).toBe(false);
    expect(flow()).toHaveLength(1);
    expect(alertSpy).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});

// 110 final review fix 2: zIndex orders siblings only, so the Filter button's long-press name
// (hung below the tabs) was drawn under the memory list on iOS/Android. The tabs' container
// stacks above the body, and stays below the header (zIndex 10) whose names drop over the tabs.
describe('the tabs stack above the body so the Filter name is not hidden (110 final review fix 2)', () => {
  const flatStyle = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));
  it('the tabs container carries a zIndex above the body and below the header', async () => {
    await mount();
    const wrap = byTestID('new-home-tabs')[0];
    expect(wrap).toBeTruthy();
    expect(wrap.findAll((n) => n.props.testID === 'underline-tabs' && typeof n.type === 'string')).toHaveLength(1);
    const z = flatStyle(wrap.props.style).zIndex;
    expect(z).toBeGreaterThan(0);
    expect(z).toBeLessThan(10);
  });
});
