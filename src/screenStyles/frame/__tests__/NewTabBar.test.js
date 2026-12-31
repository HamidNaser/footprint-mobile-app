// 102 T021 (US5 scenarios 1 and 3, FR-020): the New-style bottom bar.
//
// Home · Journal · Family · Friends · Places · Timeline in the navigator's order, outlined icons,
// compact labels, the chosen tab in the cover colour on a soft tint (`tabBar.activeTint`), a solid
// background and the phone's safe areas. Presses, long presses, roles, labels and selected states
// work as React Navigation's default `BottomTabBar` does, so each tab goes where it goes today.
import React from 'react';
import { Platform, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

let mockLook = 'white';
let mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook }) }));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  const Ionicons = ({ name, color }) => <T testID={`icon-${name}`} style={{ color }}>{name}</T>;
  return { Ionicons };
});

const { NewTabBar, NEW_TAB_BAR_HEIGHT } = require('../NewTabBar');
const { BottomTabBarHeightCallbackContext } = require('@react-navigation/bottom-tabs');

const NAMES = ['Home', 'Journal', 'Family', 'Friends', 'Places', 'Timeline'];
const OUTLINE = {
  Home: 'home-outline',
  Journal: 'book-outline',
  Family: 'people-outline',
  Friends: 'person-add-outline',
  Places: 'map-outline',
  Timeline: 'git-branch-outline',
};

function makeProps({ index = 1, options = {}, insets = { top: 0, right: 0, bottom: 0, left: 0 }, prevent = false } = {}) {
  const routes = NAMES.map((name) => ({ key: `${name}-key`, name, params: name === 'Journal' ? { from: 'x' } : undefined }));
  const descriptors = {};
  routes.forEach((r) => { descriptors[r.key] = { options: { ...(options[r.name] || {}) }, route: r }; });
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented: prevent })),
    dispatch: jest.fn(),
  };
  return {
    state: { key: 'tabs-key', index, routes, routeNames: NAMES },
    descriptors,
    navigation,
    insets,
  };
}

const mount = (el) => {
  let tree;
  act(() => { tree = renderer.create(el); });
  return tree;
};
const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));
const items = (tree) => tree.root.findAll((n) => typeof n.type !== 'string' && n.props.route && typeof n.props.onPress === 'function');
// The pressable itself (the composite that holds onPress and the accessibility props).
const pressableBy = (tree, testID) => tree.root.findAll(
  (n) => typeof n.type !== 'string' && n.props.testID === testID && typeof n.props.onPress === 'function' && n.props.accessibilityState !== undefined,
)[0];
const button = (tree, name) => pressableBy(tree, `new-tab-bar-${name}`);
const labelOf = (tree, name) => tree.root.findAll((n) => n.props.testID === `new-tab-bar-label-${name}` && typeof n.type !== 'string')[0];
const iconOf = (tree, name) => tree.root.findAll((n) => n.props.testID === `new-tab-bar-icon-${name}`)[0];

describe.each(['white', 'dark'])('NewTabBar (102 T021, %s)', (look) => {
  beforeEach(() => { mockLook = look; mockCover = '#0066ad'; });
  const tb = () => screenStyleColours(look, mockCover).tabBar;

  it('shows the six tabs in the navigator order with compact labels and outlined icons', () => {
    const tree = mount(<NewTabBar {...makeProps()} />);
    expect(items(tree).map((n) => n.props.route.name)).toEqual(NAMES);
    NAMES.forEach((name) => {
      expect([].concat(labelOf(tree, name).props.children).join('')).toBe(name);
      expect(flat(labelOf(tree, name).props.style).fontSize).toBeLessThanOrEqual(12);
      // Outlined on every tab, the chosen one too.
      expect(iconOf(tree, name).findAll((n) => n.props.testID === `icon-${OUTLINE[name]}`).length).toBeGreaterThan(0);
    });
  });

  it('draws the chosen tab in the cover colour on a soft tint, the others quiet, on a solid background', () => {
    const tree = mount(<NewTabBar {...makeProps({ index: 1 })} />);
    const bar = tree.root.findAll((n) => n.props.testID === 'new-tab-bar' && typeof n.type === 'string')[0];
    const barStyle = flat(bar.props.style);
    expect(barStyle.backgroundColor).toBe(tb().background);
    expect(barStyle.borderTopColor).toBe(tb().line);
    expect(barStyle.position).toBeUndefined(); // in flow: the screen (and its + button) ends above it

    expect(flat(labelOf(tree, 'Journal').props.style).color).toBe(tb().activeLabel);
    expect(tree.root.findAll((n) => n.props.testID === 'icon-book-outline')[0].props.style.color).toBe(tb().activeIcon);
    const tint = tree.root.findAll((n) => n.props.testID === 'new-tab-bar-tint-Journal' && typeof n.type === 'string')[0];
    expect(flat(tint.props.style).backgroundColor).toBe(tb().activeTint);

    ['Home', 'Family', 'Friends', 'Places', 'Timeline'].forEach((name) => {
      expect(flat(labelOf(tree, name).props.style).color).toBe(tb().label);
      expect(tree.root.findAll((n) => n.props.testID === `icon-${OUTLINE[name]}`)[0].props.style.color).toBe(tb().icon);
      const other = tree.root.findAll((n) => n.props.testID === `new-tab-bar-tint-${name}` && typeof n.type === 'string')[0];
      expect(flat(other.props.style).backgroundColor).toBeUndefined();
    });
  });

  it('follows the cover colour', () => {
    mockCover = '#c2185b';
    const tree = mount(<NewTabBar {...makeProps({ index: 0 })} />);
    expect(flat(labelOf(tree, 'Home').props.style).color).toBe(screenStyleColours(look, '#c2185b').tabBar.activeLabel);
  });

  it('every text sets a colour', () => {
    const tree = mount(<NewTabBar {...makeProps()} />);
    tree.root.findAllByType(Text).forEach((t) => { expect(flat(t.props.style).color).toBeTruthy(); });
  });
});

describe('NewTabBar: safe areas, size and the navigator', () => {
  beforeEach(() => { mockLook = 'white'; mockCover = '#0066ad'; });

  it('stays clear of the safe areas', () => {
    const tree = mount(<NewTabBar {...makeProps({ insets: { top: 47, right: 12, bottom: 34, left: 10 } })} />);
    const bar = tree.root.findAll((n) => n.props.testID === 'new-tab-bar' && typeof n.type === 'string')[0];
    const s = flat(bar.props.style);
    expect(s.paddingBottom).toBe(34);
    expect(s.paddingLeft).toBe(10);
    expect(s.paddingRight).toBe(12);
    expect(s.paddingTop ?? 0).toBe(0);
  });

  it('has room for its buttons above the safe area, and every tab is at least 48 high', () => {
    const tree = mount(<NewTabBar {...makeProps()} />);
    const row = tree.root.findAll((n) => n.props.testID === 'new-tab-bar-row' && typeof n.type === 'string')[0];
    expect(flat(row.props.style).minHeight).toBe(NEW_TAB_BAR_HEIGHT);
    expect(NEW_TAB_BAR_HEIGHT).toBeGreaterThanOrEqual(48);
    NAMES.forEach((name) => {
      const s = flat(button(tree, name).props.style);
      expect(s.minHeight).toBeGreaterThanOrEqual(48);
      expect(s.flex).toBe(1); // six equal columns: about 60 wide on a 360 phone
    });
  });

  it('tells the navigator its height, as the default bar does', () => {
    const onHeight = jest.fn();
    const tree = mount(
      <BottomTabBarHeightCallbackContext.Provider value={onHeight}>
        <NewTabBar {...makeProps()} />
      </BottomTabBarHeightCallbackContext.Provider>,
    );
    const bar = tree.root.findAll((n) => n.props.testID === 'new-tab-bar' && typeof n.type === 'string')[0];
    act(() => { bar.props.onLayout({ nativeEvent: { layout: { height: 90, width: 390, x: 0, y: 0 } } }); });
    expect(onHeight).toHaveBeenCalledWith(90);
  });
});

describe('NewTabBar: presses go where they go today', () => {
  beforeEach(() => { mockLook = 'white'; mockCover = '#0066ad'; });

  it.each(NAMES.filter((n) => n !== 'Journal'))('pressing %s sends tabPress and navigates to it', (name) => {
    const props = makeProps({ index: 1 });
    const tree = mount(<NewTabBar {...props} />);
    act(() => { button(tree, name).props.onPress(); });
    expect(props.navigation.emit).toHaveBeenCalledWith({ type: 'tabPress', target: `${name}-key`, canPreventDefault: true });
    expect(props.navigation.dispatch).toHaveBeenCalledWith({
      type: 'NAVIGATE',
      payload: { name, params: undefined },
      target: 'tabs-key',
    });
  });

  it('pressing a tab passes its params, as the default bar does', () => {
    const props = makeProps({ index: 0 });
    const tree = mount(<NewTabBar {...props} />);
    act(() => { button(tree, 'Journal').props.onPress(); });
    expect(props.navigation.dispatch.mock.calls[0][0].payload).toEqual({ name: 'Journal', params: { from: 'x' } });
  });

  it('pressing the chosen tab only sends tabPress (the screen decides, e.g. back to its first page)', () => {
    const props = makeProps({ index: 1 });
    const tree = mount(<NewTabBar {...props} />);
    act(() => { button(tree, 'Journal').props.onPress(); });
    expect(props.navigation.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'Journal-key', canPreventDefault: true });
    expect(props.navigation.dispatch).not.toHaveBeenCalled();
  });

  it('a listener that prevents the default keeps the tab where it is', () => {
    const props = makeProps({ index: 1, prevent: true });
    const tree = mount(<NewTabBar {...props} />);
    act(() => { button(tree, 'Family').props.onPress(); });
    expect(props.navigation.emit).toHaveBeenCalled();
    expect(props.navigation.dispatch).not.toHaveBeenCalled();
  });

  it('a long press sends tabLongPress', () => {
    const props = makeProps({ index: 1 });
    const tree = mount(<NewTabBar {...props} />);
    act(() => { button(tree, 'Places').props.onLongPress(); });
    expect(props.navigation.emit).toHaveBeenCalledWith({ type: 'tabLongPress', target: 'Places-key' });
  });
});

describe('NewTabBar: accessibility as today', () => {
  beforeEach(() => { mockLook = 'white'; mockCover = '#0066ad'; });

  it('uses the default bar roles, labels and selected states', () => {
    const tree = mount(<NewTabBar {...makeProps({ index: 2 })} />);
    const role = Platform.select({ ios: 'button', default: 'tab' });
    const list = tree.root.findAll((n) => typeof n.type === 'string' && n.props.role === 'tablist');
    expect(list.length).toBe(1);
    NAMES.forEach((name, i) => {
      const b = button(tree, name);
      expect(b.props.accessibilityRole).toBe(role);
      expect(b.props.accessibilityState).toEqual({ selected: name === 'Family' });
      expect(b.props['aria-selected']).toBe(name === 'Family');
      const label = Platform.OS === 'ios' ? `${name}, tab, ${i + 1} of 6` : undefined;
      expect(b.props.accessibilityLabel).toBe(label);
    });
  });

  it('honours tabBarAccessibilityLabel, tabBarButtonTestID, tabBarLabel and title options', () => {
    const tree = mount(<NewTabBar {...makeProps({
      options: {
        Home: { tabBarAccessibilityLabel: 'Go home', tabBarButtonTestID: 'home-tab' },
        Family: { title: 'Kin' },
        Friends: { tabBarLabel: 'Pals' },
      },
    })} />);
    const home = pressableBy(tree, 'home-tab');
    expect(home.props.accessibilityLabel).toBe('Go home');
    expect([].concat(labelOf(tree, 'Family').props.children).join('')).toBe('Kin');
    expect([].concat(labelOf(tree, 'Friends').props.children).join('')).toBe('Pals');
  });
});
