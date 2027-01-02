// 096 T007 (FR-002 to FR-005, FR-015, FR-017, FR-020; US1-2, US1-3): the New Events screen.
// NewPage; NewHeader "Events" with a back arrow (goBack), no calendar, the bell and the picture;
// UnderlineTabs from EVENT_TABS (chosen one selected, initialTab honoured, a tap switches the
// list); HeadingRow with the chosen tab's label and one round "New event" button carrying the
// 16px, stroke 2 calendar-plus icon in the button's colour; header, tabs and heading present while
// loading, empty and on error; no round "+", no date control, no pop-up.
jest.setTimeout(30000);

let mockLook = 'white';
let mockNav;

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
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}`, style: { color: 'black' } }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav, useFocusEffect: () => {} }));
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', name: 'Hana' } }) }));
jest.mock('../../../hooks/useEvents', () => ({ useEvents: jest.fn() }));
jest.mock('../NewEventCard', () => {
  const NewEventCard = () => null;
  return { NewEventCard, default: NewEventCard };
});

import React from 'react';
import { Alert, Modal, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import Svg, { Line, Rect } from 'react-native-svg';

import NewEventsScreen from '../NewEventsScreen';
import { CalendarPlusIcon } from '../CalendarPlusIcon';
import { NewEventsList } from '../NewEventsList';
import { NewEventCard } from '../NewEventCard';
import { NewPage } from '../../frame/NewPage';
import { NewHeader } from '../../frame/NewHeader';
import { UnderlineTabs } from '../../frame/UnderlineTabs';
import { HeadingRow } from '../../frame/HeadingRow';
import { RoundIconButton } from '../../frame/RoundIconButton';
import { EVENT_TABS } from '../../../data/eventsData';
import { useEvents } from '../../../hooks/useEvents';
import { screenStyleColours } from '../../../theme/screenStyleColours';

global.IS_REACT_ACT_ENVIRONMENT = true;

const EVENTS = {
  my: [{ id: 'm1', title: 'Picnic', tab: 'my' }],
  invites: [{ id: 'i1', title: 'Wedding', tab: 'invites' }, { id: 'i2', title: 'Party', tab: 'invites' }],
  drafts: [{ id: 'd1', title: 'Draft one', tab: 'drafts' }],
};
const refresh = jest.fn();
let state; // what useEvents returns: 'rows' | 'loading' | 'empty' | 'error'

function useEventsFake(tab) {
  if (state === 'loading') return { events: [], isLoading: true, error: null, refresh };
  if (state === 'empty') return { events: [], isLoading: false, error: null, refresh };
  if (state === 'error') return { events: [], isLoading: false, error: { message: 'Down', status: 503 }, refresh };
  return { events: EVENTS[tab], isLoading: false, error: null, refresh };
}

const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const texts = (tree) => tree.root.findAllByType(Text).map(textOf);
const hosts = (tree, id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const has = (tree, id) => hosts(tree, id).length > 0;
const pressable = (tree, label) => tree.root.findAll((n) => n.props.accessibilityLabel === label
  && typeof n.props.onPress === 'function' && typeof n.type !== 'string')[0];
const selected = (tree, id) => hosts(tree, `underline-tab-${id}`)[0].props.accessibilityState.selected;
const chooseTab = (tree, id) => act(async () => {
  tree.root.findAll((n) => n.props.testID === `underline-tab-${id}` && typeof n.props.onPress === 'function')[0].props.onPress();
});

let tree;
async function mount(route = { name: 'Events', key: 'k-events' }) {
  await act(async () => {
    tree = renderer.create(<NewEventsScreen navigation={mockNav} route={route} />);
  });
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLook = 'white';
  state = 'rows';
  mockNav = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) };
  useEvents.mockImplementation(useEventsFake);
});
afterEach(() => {
  if (tree) act(() => tree.unmount());
  tree = null;
});

describe('NewEventsScreen: frame', () => {
  it('sits on NewPage with NewHeader "Events", back, no calendar, bell and picture', async () => {
    await mount();
    expect(tree.root.findAllByType(NewPage)).toHaveLength(1);
    const header = tree.root.findByType(NewHeader);
    expect(header.props.title).toBe('Events');
    expect(header.props.showCalendar).toBe(false);
    expect(textOf(hosts(tree, 'new-header-title')[0])).toBe('Events');
    expect(has(tree, 'new-header-events')).toBe(false);
    // the bell has no action, as today; it is found by its name
    expect(tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Notifications')).not.toHaveLength(0);
    expect(has(tree, 'new-header-bell')).toBe(true);
    expect(pressable(tree, 'My Profile')).toBeTruthy();
  });

  it('back calls navigation.goBack', async () => {
    await mount();
    await act(async () => { pressable(tree, 'Back').props.onPress(); });
    expect(mockNav.goBack).toHaveBeenCalledTimes(1);
  });

  it('the picture opens Profile', async () => {
    await mount();
    await act(async () => { pressable(tree, 'My Profile').props.onPress(); });
    expect(mockNav.navigate).toHaveBeenCalledWith('Profile');
  });

  it('"Events" is in the fixed text colour in White and Dark', async () => {
    for (const look of ['white', 'dark']) {
      mockLook = look;
      await mount();
      const title = hosts(tree, 'new-header-title')[0];
      const style = [].concat(title.props.style).reduce((a, s) => ({ ...a, ...s }), {});
      expect(style.color).toBe(look === 'white' ? '#302b25' : '#f4efe7');
      expect(style.fontFamily).toBe('DancingScript');
      act(() => tree.unmount());
      tree = null;
    }
  });
});

describe('NewEventsScreen: tabs', () => {
  it('draws UnderlineTabs from EVENT_TABS with My events chosen by default', async () => {
    await mount();
    const tabs = tree.root.findByType(UnderlineTabs);
    expect(tabs.props.paleLine).toBe(true); // 096-Q1 (answer B): only New Events and New Timeline draw the paler tab line.
    expect(tabs.props.tabs.map((t) => [t.id, t.label])).toEqual(EVENT_TABS.map((t) => [t.id, t.label]));
    expect(tabs.props.activeId).toBe('my');
    const roles = tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab');
    expect(roles.map((r) => texts({ root: r }).join(''))).toEqual(['My events', 'Invites', 'Drafts']);
    expect(selected(tree, 'my')).toBe(true);
    expect(selected(tree, 'invites')).toBe(false);
    expect(selected(tree, 'drafts')).toBe(false);
  });

  it('honours initialTab "drafts" (US1-3)', async () => {
    await mount({ name: 'Events', key: 'k', params: { initialTab: 'drafts' } });
    expect(selected(tree, 'drafts')).toBe(true);
    expect(selected(tree, 'my')).toBe(false);
    expect(tree.root.findByType(NewEventsList).props.tab).toBe('drafts');
    expect(tree.root.findAllByType(NewEventCard).map((c) => c.props.event.id)).toEqual(['d1']);
  });

  it('a tap on a tab switches the list and the heading', async () => {
    await mount();
    expect(tree.root.findAllByType(NewEventCard).map((c) => c.props.event.id)).toEqual(['m1']);
    await chooseTab(tree, 'invites');
    expect(selected(tree, 'invites')).toBe(true);
    expect(selected(tree, 'my')).toBe(false);
    expect(useEvents).toHaveBeenLastCalledWith('invites');
    const list = tree.root.findByType(NewEventsList);
    expect(list.props.tab).toBe('invites');
    expect(tree.root.findAllByType(NewEventCard).map((c) => [c.props.event.id, c.props.tab])).toEqual([['i1', 'invites'], ['i2', 'invites']]);
    expect(tree.root.findByType(HeadingRow).props.title).toBe('Invites');
  });
});

describe('NewEventsScreen: heading row', () => {
  it.each(EVENT_TABS.map((t) => [t.id, t.label]))('on %s shows the tab label and one "New event" button', async (id, label) => {
    await mount({ name: 'Events', key: 'k', params: { initialTab: id } });
    const heading = tree.root.findByType(HeadingRow);
    expect(heading.props.title).toBe(label);
    expect(textOf(hosts(tree, 'heading-row-title')[0])).toBe(label);
    const buttons = tree.root.findAllByType(RoundIconButton);
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.label).toBe('New event');
  });

  it('the button opens the new-event form', async () => {
    await mount();
    await act(async () => { pressable(tree, 'New event').props.onPress(); });
    expect(mockNav.navigate).toHaveBeenCalledWith('EventForm', { mode: 'create' });
  });

  it('carries the 16px, stroke 2 calendar-plus icon in the button colour (White strong, Dark ink)', async () => {
    for (const look of ['white', 'dark']) {
      mockLook = look;
      await mount();
      const button = tree.root.findByType(RoundIconButton);
      const icon = button.findByType(CalendarPlusIcon);
      const { panel } = screenStyleColours(look);
      const expected = look === 'dark' ? panel.text : panel.strong;
      expect(icon.props.color).toBe(expected);
      const svg = icon.findByType(Svg);
      expect(svg.props.width).toBe(16);
      expect(svg.props.height).toBe(16);
      expect(svg.props.viewBox).toBe('0 0 24 24');
      const shapes = [...icon.findAllByType(Rect), ...icon.findAllByType(Line)];
      shapes.forEach((s) => {
        expect(s.props.stroke).toBe(expected);
        expect(s.props.strokeWidth).toBe(2);
        expect(s.props.strokeLinecap).toBe('round');
      });
      act(() => tree.unmount());
      tree = null;
    }
  });

  it('the icon is the brief\'s calendar-plus shape', () => {
    let t;
    act(() => { t = renderer.create(<CalendarPlusIcon color="#000" />); });
    const rect = t.root.findByType(Rect);
    expect([rect.props.x, rect.props.y, rect.props.width, rect.props.height, rect.props.rx].map(Number)).toEqual([3, 5, 18, 16, 3]);
    const lines = t.root.findAllByType(Line).map((l) => [l.props.x1, l.props.y1, l.props.x2, l.props.y2].map(Number));
    expect(lines).toEqual(expect.arrayContaining([
      [3, 10, 21, 10],
      [8, 3, 8, 7],
      [16, 3, 16, 7],
      [12, 13, 12, 18],
      [9.5, 15.5, 14.5, 15.5],
    ]));
    expect(lines).toHaveLength(5);
    act(() => t.unmount());
  });
});

describe('NewEventsScreen: states', () => {
  it.each(['loading', 'empty', 'error'])('header, tabs and heading row are present while %s', async (s) => {
    state = s;
    await mount();
    expect(tree.root.findAllByType(NewHeader)).toHaveLength(1);
    expect(tree.root.findAllByType(UnderlineTabs)).toHaveLength(1);
    expect(tree.root.findAllByType(HeadingRow)).toHaveLength(1);
    expect(pressable(tree, 'New event')).toBeTruthy();
    const list = tree.root.findByType(NewEventsList);
    expect(list.props.isLoading).toBe(s === 'loading');
    if (s === 'error') {
      expect(list.props.error).toEqual({ message: 'Down', status: 503 });
      expect(texts(tree)).toContain('Down');
    }
  });

  it('passes the hook values to the list', async () => {
    await mount();
    const list = tree.root.findByType(NewEventsList);
    expect(list.props.events).toBe(EVENTS.my);
    expect(list.props.refreshing).toBe(false);
    expect(typeof list.props.onRefresh).toBe('function');
    expect(list.props.onRetry).toBe(refresh);
    await act(async () => { list.props.onSelect(EVENTS.my[0]); });
    expect(mockNav.navigate).toHaveBeenCalledWith('EventDetail', { eventId: 'm1', event: EVENTS.my[0] });
  });

  it('the header, tabs and heading sit outside the list', async () => {
    await mount();
    const list = tree.root.findByType(NewEventsList);
    [NewHeader, UnderlineTabs, HeadingRow].forEach((type) => {
      expect(list.findAllByType(type)).toHaveLength(0);
    });
  });
});

describe('NewEventsScreen: what is gone', () => {
  it('has no round "+", no date control and no pop-up', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    for (const s of ['rows', 'loading', 'empty', 'error']) {
      state = s;
      await mount();
      expect(tree.root.findAllByType(Modal)).toHaveLength(0);
      expect(texts(tree)).not.toContain('+');
      expect(has(tree, 'icon-add')).toBe(false);
      expect(has(tree, 'icon-add-circle')).toBe(false);
      expect(has(tree, 'new-header-events')).toBe(false);
      const dateish = tree.root.findAll((n) => typeof n.type === 'string'
        && /date|month|picker|new-header-events/i.test(`${n.props.accessibilityLabel ?? ''} ${n.props.testID ?? ''}`));
      expect(dateish).toHaveLength(0);
      // the only named buttons with an action are back, the picture and "New event" (the bell has none, as today)
      const named = tree.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function'
        && typeof n.props.accessibilityLabel === 'string').map((n) => n.props.accessibilityLabel);
      expect([...new Set(named)].sort()).toEqual(['Back', 'My Profile', 'New event']);
      act(() => tree.unmount());
      tree = null;
    }
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});

// 110 final review fix round 2: zIndex orders siblings only. The heading row sits inside the
// content container whose next sibling is the list, so that container stacks above the list,
// or a heading-row icon's long-press name is drawn under the list on native.
describe('the heading row\'s container stacks above the list (110 final review fix round 2)', () => {
  it('the content container around the tabs and heading row carries a zIndex', async () => {
    await mount();
    const row = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'heading-row')[0];
    expect(row).toBeTruthy();
    let box = row.parent;
    // The content container: the nearest view holding both the tabs and the heading row.
    while (box && (typeof box.type !== 'string' || !box.findAll((n) => n.props.testID === 'underline-tabs').length)) box = box.parent;
    const style = Object.assign({}, ...[].concat(box.props.style).flat(Infinity).filter(Boolean));
    expect(style.zIndex).toBeGreaterThan(0);
    expect(style.zIndex).toBeLessThan(10);
  });
});
