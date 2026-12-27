// 094 T011 (FR-003, FR-004, FR-023, US1-2): New Timeline's header and tabs, the two parts
// `TimelineScreen` draws in place of today's "Timeline" title and mode switch.
// Header: the frame's `NewHeader` with "Timeline" in the blue script; the Events calendar opens
// Events, the bell does nothing (as Home's today), the picture opens Profile.
// Tabs: the frame's `UnderlineTabs` with Generations, Same year, Same age (today's words and ids),
// the current mode chosen, and a tap reporting the tab's mode to `onChange`.
let mockLook = 'white';
const mockCover = '#0066ad';
const mockNav = { navigate: jest.fn() };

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
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-1', name: 'Nadia' } }) }));

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { TimelineHeader, TimelineTabs, TIMELINE_TABS } from '../NewHeaderAndTabs';
import { NewHeader } from '../../frame/NewHeader';
import { UnderlineTabs } from '../../frame/UnderlineTabs';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { TIMELINE_MODES } from '../../../screens/TimelineScreen';

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const one = (t, id) => { const found = hosts(t, id); expect(found).toHaveLength(1); return found[0]; };
const pressable = (t, id) => t.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string')[0];
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');

beforeEach(() => { mockLook = 'white'; mockNav.navigate.mockClear(); });

describe('TimelineHeader', () => {
  it('is the frame NewHeader titled "Timeline", with no back arrow', () => {
    const t = mount(<TimelineHeader mode="generations" onChange={jest.fn()} navigation={mockNav} />);
    const header = t.root.findByType(NewHeader);
    expect(header.props.title).toBe('Timeline');
    expect(header.props.onBack).toBeUndefined();
    expect(textOf(one(t, 'new-header-title'))).toBe('Timeline');
    expect(hosts(t, 'new-header-back')).toHaveLength(0);
  });

  it.each([['white'], ['dark']])('the title is the blue script (%s)', (look) => {
    mockLook = look;
    const t = mount(<TimelineHeader mode="generations" onChange={jest.fn()} navigation={mockNav} />);
    const style = StyleSheet.flatten(one(t, 'new-header-title').props.style);
    expect(style.fontFamily).toBe('DancingScript');
    expect(style.color).toBe(screenStyleColours(look, mockCover).header.title);
  });

  it('the Events calendar opens Events, the picture opens Profile, the bell does nothing', () => {
    const t = mount(<TimelineHeader mode="generations" onChange={jest.fn()} navigation={mockNav} />);
    act(() => { pressable(t, 'new-header-events').props.onPress(); });
    expect(mockNav.navigate).toHaveBeenLastCalledWith('Events');
    act(() => { pressable(t, 'new-header-profile').props.onPress(); });
    expect(mockNav.navigate).toHaveBeenLastCalledWith('Profile');
    expect(pressable(t, 'new-header-bell').props.onPress).toBeUndefined();
    expect(mockNav.navigate).toHaveBeenCalledTimes(2);
  });
});

describe('TimelineTabs', () => {
  it('are the frame UnderlineTabs: Generations, Same year, Same age, with today\'s mode ids', () => {
    expect(TIMELINE_TABS.map((tab) => tab.id)).toEqual([
      TIMELINE_MODES.GENERATIONS, TIMELINE_MODES.SAME_YEAR, TIMELINE_MODES.SAME_AGE,
    ]);
    const t = mount(<TimelineTabs mode="sameYear" onChange={jest.fn()} navigation={mockNav} />);
    const tabs = t.root.findByType(UnderlineTabs);
    expect(tabs.props.paleLine).toBe(true); // 096-Q1 (answer B): only New Events and New Timeline draw the paler tab line.
    expect(tabs.props.tabs.map((tab) => tab.label)).toEqual(['Generations', 'Same year', 'Same age']);
    expect(tabs.props.activeId).toBe('sameYear');
    expect(tabs.props.trailing).toBeUndefined();
  });

  it.each([['generations'], ['sameYear'], ['sameAge']])('marks %s as the chosen tab', (mode) => {
    const t = mount(<TimelineTabs mode={mode} onChange={jest.fn()} navigation={mockNav} />);
    TIMELINE_TABS.forEach(({ id }) => {
      expect(one(t, `underline-tab-${id}`).props.accessibilityState.selected).toBe(id === mode);
    });
  });

  it('a tap reports that tab\'s mode to onChange', () => {
    const onChange = jest.fn();
    const t = mount(<TimelineTabs mode="generations" onChange={onChange} navigation={mockNav} />);
    act(() => { pressable(t, 'underline-tab-sameAge').props.onPress(); });
    act(() => { pressable(t, 'underline-tab-sameYear').props.onPress(); });
    expect(onChange.mock.calls).toEqual([['sameAge'], ['sameYear']]);
  });

  it('every text sets a colour', () => {
    const t = mount(<TimelineTabs mode="generations" onChange={jest.fn()} navigation={mockNav} />);
    t.root.findAllByType(Text).forEach((n) => {
      expect(StyleSheet.flatten(n.props.style).color).toEqual(expect.any(String));
    });
  });
});
