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
import { Text } from 'react-native';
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
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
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

/** The list and the answered note as probes: their props are what this file reads. */
jest.mock('../ForYouList', () => {
  const ForYouList = () => null;
  ForYouList.displayName = 'ForYouListProbe';
  return { __esModule: true, ForYouList, default: ForYouList };
});
jest.mock('../../../components/requests/MemoryAnsweredNote', () => {
  const Note = () => null;
  Note.displayName = 'MemoryAnsweredNoteProbe';
  return { __esModule: true, default: Note };
});

const NewHomeScreen = require('../NewHomeScreen').default;
const { ForYouList } = require('../ForYouList');
const MemoryAnsweredNote = require('../../../components/requests/MemoryAnsweredNote').default;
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
});
afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('the Home stub (084 phone-plug-in.md)', () => {
  it('holds the New Home screen, with no extra pages', () => {
    expect(home.Screen).toBe(NewHomeScreen);
    expect(home.routes).toBeUndefined();
    expect(getNewScreen('home')).toBe(home);
    expect(getStackRoutes('home')).toEqual([]);
  });

  it('has a stand-in Preview (until T023) that draws without a navigator or requests', async () => {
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
