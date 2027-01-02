// 084 T012: underline tabs, heading row and round icon button. Sizes, lines and colours from the
// brief's "Exact look" (Tabs and heading row) and contract section 4; White and Dark.
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

let mockLook = 'white';

jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook }) }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }) => <T style={{ color: '#000' }}>{name}</T> };
});

const { UnderlineTabs } = require('../UnderlineTabs');
const { HeadingRow } = require('../HeadingRow');
const { RoundIconButton } = require('../RoundIconButton');

const mount = (el) => {
  let tree;
  act(() => { tree = renderer.create(el); });
  return tree;
};
const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));
const byId = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const press = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string')[0];
const byLabel = (tree, label) => tree.root.findAll(
  (n) => n.props.accessibilityLabel === label && typeof n.type !== 'string',
)[0];
const touch = (node) => {
  const s = flat(node.props.style);
  const slop = node.props.hitSlop || {};
  return {
    w: Math.max(s.width ?? 0, s.minWidth ?? 0) + (slop.left || 0) + (slop.right || 0),
    h: Math.max(s.height ?? 0, s.minHeight ?? 0) + (slop.top || 0) + (slop.bottom || 0),
  };
};
const textOf = (node) => node.findAllByType(Text).map((t) => [].concat(t.props.children).join('')).join('|');

const tabs = [
  { id: 'a', label: 'Family', count: 3 },
  { id: 'b', label: 'Requests', count: 0 },
  { id: 'c', label: 'Groups' },
  { id: 'd', label: 'Other', count: null },
];

describe.each(['white', 'dark'])('UnderlineTabs quiet badge style (102 T010, %s)', (look) => {
  const tb = () => screenStyleColours(look).tabBar;
  const quietTabs = [
    { id: 'a', label: 'My Journal' },
    { id: 'b', label: 'Untold Stories', count: 1248 },
    { id: 'c', label: 'Hidden', count: 0 },
  ];
  beforeEach(() => { mockLook = look; });

  it('chosen label and line in the cover colour, the other grey; badge a soft pill', () => {
    const tree = mount(<UnderlineTabs tabs={quietTabs} activeId="b" onChange={() => {}} quietBadge />);
    expect(flat(byId(tree, 'underline-tab-label-b')[0].props.style).color).toBe(tb().activeLabel);
    expect(flat(byId(tree, 'underline-tab-label-a')[0].props.style).color).toBe(tb().label);
    expect(flat(byId(tree, 'underline-tab-b')[0].props.style).borderBottomColor).toBe(tb().activeLabel);
    expect(flat(byId(tree, 'underline-tab-badge-b')[0].props.style).backgroundColor).toBe(tb().badgeFill);
    expect(flat(byId(tree, 'underline-tab-badge-text-b')[0].props.style).color).toBe(tb().badgeInk);
  });

  it('grows with a large count (no fixed width) and is hidden at 0', () => {
    const tree = mount(<UnderlineTabs tabs={quietTabs} activeId="a" onChange={() => {}} quietBadge />);
    const badge = flat(byId(tree, 'underline-tab-badge-b')[0].props.style);
    expect(badge.width).toBeUndefined();
    expect(badge.flexShrink).toBe(0);
    expect(textOf(byId(tree, 'underline-tab-badge-b')[0])).toBe('1,248'); // 102 T015: thousands separator on the New path
    expect(byId(tree, 'underline-tab-badge-c')).toHaveLength(0);
  });

  it('draws the soft pill measured values (103 T014)', () => {
    const tree = mount(<UnderlineTabs tabs={quietTabs} activeId="a" onChange={() => {}} quietBadge />);
    expect(flat(byId(tree, 'underline-tab-badge-b')[0].props.style)).toMatchObject({
      height: 20, minWidth: 20, paddingHorizontal: 7, borderRadius: 10,
    });
    const text = byId(tree, 'underline-tab-badge-text-b')[0];
    expect(flat(text.props.style)).toMatchObject({ fontSize: 11, fontWeight: '700' });
    expect(text.props.numberOfLines).toBe(1);
  });

  it('without the prop the badge and labels are as before', () => {
    const tree = mount(<UnderlineTabs tabs={quietTabs} activeId="b" onChange={() => {}} />);
    expect(flat(byId(tree, 'underline-tab-badge-b')[0].props.style).backgroundColor)
      .toBe(screenStyleColours(look).panel.strong);
  });
});

describe.each(['white', 'dark'])('UnderlineTabs (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const c = () => screenStyleColours(look).panel;

  // 096-Q1 (owner's answer B): the line rule is `panel.line` unless the screen asks for the paler
  // `panel.tabLine` with `paleLine` -- only New Events and New Timeline do.
  it('draws the line rule in panel.line by default and panel.tabLine with paleLine', () => {
    const plain = mount(<UnderlineTabs tabs={tabs} activeId="a" onChange={() => {}} />);
    expect(flat(byId(plain, 'underline-tabs')[0].props.style).borderBottomColor).toBe(c().line);
    const pale = mount(<UnderlineTabs tabs={tabs} activeId="a" onChange={() => {}} paleLine />);
    expect(flat(byId(pale, 'underline-tabs')[0].props.style).borderBottomColor).toBe(c().tabLine);
    // 103 T002: both are the fixed border colour now.
    expect(c().tabLine).toBe(c().line);
  });

  it('draws equal-width tabs with 13px text, padding 7, no box, and a 1px line rule under the row', () => {
    const tree = mount(<UnderlineTabs tabs={tabs} activeId="a" onChange={() => {}} />);
    const row = flat(byId(tree, 'underline-tabs')[0].props.style);
    expect(row).toMatchObject({ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c().line });
    expect(c().line).toBeTruthy();
    tabs.forEach((t) => {
      const tab = flat(byId(tree, `underline-tab-${t.id}`)[0].props.style);
      expect(tab).toMatchObject({ flex: 1, paddingVertical: 7 });
      expect(tab.backgroundColor).toBeUndefined();
      const label = flat(byId(tree, `underline-tab-label-${t.id}`)[0].props.style);
      expect(label.fontSize).toBe(13);
      expect(label.color).toBeTruthy();
    });
  });

  it('marks the chosen tab with a 2.5px underline in strong and bold text; others have none', () => {
    const tree = mount(<UnderlineTabs tabs={tabs} activeId="b" onChange={() => {}} />);
    const chosen = flat(byId(tree, 'underline-tab-b')[0].props.style);
    expect(chosen).toMatchObject({ borderBottomWidth: 2.5, borderBottomColor: c().strong });
    expect(flat(byId(tree, 'underline-tab-label-b')[0].props.style).fontWeight).toBe('700');
    const other = flat(byId(tree, 'underline-tab-a')[0].props.style);
    expect(other.borderBottomWidth ?? 0).toBeLessThanOrEqual(2.5);
    expect(other.borderBottomColor).not.toBe(c().strong);
    expect(flat(byId(tree, 'underline-tab-label-a')[0].props.style).fontWeight).not.toBe('700');
  });

  it('gives each tab the tab role with a selected state', () => {
    const tree = mount(<UnderlineTabs tabs={tabs} activeId="c" onChange={() => {}} />);
    tabs.forEach((t) => {
      const node = byId(tree, `underline-tab-${t.id}`)[0];
      expect(node.props.accessibilityRole).toBe('tab');
      expect(node.props.accessibilityState).toMatchObject({ selected: t.id === 'c' });
    });
  });

  it('gives each tab a touch area of at least 44 while keeping padding 7', () => {
    const tree = mount(<UnderlineTabs tabs={tabs} activeId="a" onChange={() => {}} />);
    tabs.forEach((t) => {
      const tab = press(tree, `underline-tab-${t.id}`);
      expect(touch(tab).h).toBeGreaterThanOrEqual(44);
      expect(flat(tab.props.style).paddingVertical).toBe(7);
    });
  });

  it('calls onChange with the tab id', () => {
    const onChange = jest.fn();
    const tree = mount(<UnderlineTabs tabs={tabs} activeId="a" onChange={onChange} />);
    act(() => { press(tree, 'underline-tab-c').props.onPress(); });
    expect(onChange).toHaveBeenCalledWith('c');
  });

  it('draws a count badge (10px bold white on strong, radius 9, padding 0 5) only when count > 0', () => {
    const tree = mount(<UnderlineTabs tabs={tabs} activeId="a" onChange={() => {}} />);
    const badge = byId(tree, 'underline-tab-badge-a')[0];
    expect(flat(badge.props.style)).toMatchObject({
      backgroundColor: c().strong, borderRadius: 9, paddingHorizontal: 5,
    });
    const text = flat(byId(tree, 'underline-tab-badge-text-a')[0].props.style);
    expect(text).toMatchObject({ fontSize: 10, fontWeight: '700', color: screenStyleColours(look).te.onFilledPill });
    ['b', 'c', 'd'].forEach((id) => expect(byId(tree, `underline-tab-badge-${id}`)).toHaveLength(0));
  });

  it('shows an optional trailing button with its label as the accessible name and a 44 touch area', () => {
    const onPress = jest.fn();
    const renderIcon = jest.fn(() => <Text style={{ color: '#000' }}>i</Text>);
    const tree = mount(
      <UnderlineTabs tabs={tabs} activeId="a" onChange={() => {}} trailing={{ label: 'Add friend', renderIcon, onPress }} />,
    );
    const btn = byLabel(tree, 'Add friend');
    expect(btn.props.accessibilityRole).toBe('button');
    const t = touch(btn);
    expect(t.w).toBeGreaterThanOrEqual(44);
    expect(t.h).toBeGreaterThanOrEqual(44);
    act(() => { btn.props.onPress(); });
    expect(onPress).toHaveBeenCalled();
    expect(renderIcon).toHaveBeenCalledWith(expect.objectContaining({ strokeWidth: 1.8 }));
  });

  it('shows no trailing button by default', () => {
    const tree = mount(<UnderlineTabs tabs={tabs} activeId="a" onChange={() => {}} />);
    expect(byId(tree, 'underline-tabs-trailing')).toHaveLength(0);
  });

  // 086 T026: optional trailing.active (FR-021, FR-038).
  describe('trailing.active', () => {
    const mountTrailing = (extra) => {
      const renderIcon = jest.fn(() => <Text style={{ color: '#000' }}>i</Text>);
      const tree = mount(
        <UnderlineTabs tabs={tabs} activeId="a" onChange={() => {}} trailing={{ label: 'Filter', renderIcon, onPress: () => {}, ...extra }} />,
      );
      return { tree, renderIcon, btn: byLabel(tree, 'Filter') };
    };

    it('fills the circle with panel.strong, gives the icon the white and sets selected', () => {
      const { renderIcon, btn } = mountTrailing({ active: true });
      expect(flat(btn.props.style)).toMatchObject({ backgroundColor: c().strong, width: 32, height: 32, borderRadius: 16 });
      expect(btn.props.accessibilityState).toMatchObject({ selected: true });
      expect(renderIcon).toHaveBeenCalledWith(expect.objectContaining({
        color: screenStyleColours(look).te.onFilledPill, strokeWidth: 1.8,
      }));
      const t = touch(btn);
      expect(t.w).toBeGreaterThanOrEqual(44);
      expect(t.h).toBeGreaterThanOrEqual(44);
    });

    it.each([[undefined], [false]])('is the plain button when active is %s', (active) => {
      const { renderIcon, btn } = mountTrailing({ active });
      expect(flat(btn.props.style)).toMatchObject({ backgroundColor: c().card[0], borderColor: c().line });
      expect(btn.props.accessibilityState).toBeUndefined();
      expect(renderIcon).toHaveBeenCalledWith(expect.objectContaining({ color: look === 'dark' ? c().text : c().strong }));
    });
  });
});

describe.each(['white', 'dark'])('RoundIconButton (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const all = () => screenStyleColours(look);

  it('is a 32px circle with a 1px line border and the card colour', () => {
    const tree = mount(<RoundIconButton label="Requests, 2 waiting" renderIcon={() => null} onPress={() => {}} />);
    const style = flat(byId(tree, 'round-icon-button')[0].props.style);
    expect(style).toMatchObject({
      width: 32, height: 32, borderRadius: 16, borderWidth: 1,
      borderColor: all().panel.line, backgroundColor: all().panel.card[0],
    });
  });

  it('hands its icon the strong colour (Dark: the text colour), size and stroke 1.8', () => {
    const renderIcon = jest.fn(() => null);
    mount(<RoundIconButton label="Add" renderIcon={renderIcon} onPress={() => {}} />);
    const arg = renderIcon.mock.calls[0][0];
    expect(arg.color).toBe(look === 'dark' ? all().panel.text : all().panel.strong);
    expect(arg.strokeWidth).toBe(1.8);
    expect(arg.size).toBeGreaterThan(0);
  });

  it('uses the label as its accessible name, with a touch area of at least 44', () => {
    const onPress = jest.fn();
    const tree = mount(<RoundIconButton label="Requests, 2 waiting" renderIcon={() => null} onPress={onPress} />);
    const node = byLabel(tree, 'Requests, 2 waiting');
    expect(node.props.accessibilityRole).toBe('button');
    const t = touch(node);
    expect(t.w).toBeGreaterThanOrEqual(44);
    expect(t.h).toBeGreaterThanOrEqual(44);
    act(() => { node.props.onPress(); });
    expect(onPress).toHaveBeenCalled();
  });

  it('draws a badge at the top right when given, and none otherwise', () => {
    const tree = mount(<RoundIconButton label="Requests" renderIcon={() => null} onPress={() => {}} badge={2} />);
    const badge = flat(byId(tree, 'round-icon-button-badge')[0].props.style);
    expect(badge).toMatchObject({ position: 'absolute', backgroundColor: all().panel.strong, borderRadius: 9 });
    expect(badge.top).toBeLessThanOrEqual(0);
    expect(badge.right).toBeLessThanOrEqual(0);
    expect(textOf(tree.root)).toContain('2');
    const none = mount(<RoundIconButton label="Requests" renderIcon={() => null} onPress={() => {}} />);
    expect(byId(none, 'round-icon-button-badge')).toHaveLength(0);
  });
});

describe.each(['white', 'dark'])('HeadingRow (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const panel = () => screenStyleColours(look).panel;

  it('draws the heading in 10.5px bold capitals with .16em letter spacing', () => {
    const tree = mount(<HeadingRow title="Family members" />);
    const style = flat(byId(tree, 'heading-row-title')[0].props.style);
    expect(style).toMatchObject({ fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase', color: panel().text });
    expect(style.letterSpacing).toBeCloseTo(10.5 * 0.16, 5);
  });

  it('keeps its height with no actions: room for a 32px button plus its own padding, and no invented side padding', () => {
    const bare = flat(byId(mount(<HeadingRow title="X" />), 'heading-row')[0].props.style);
    const withActions = flat(byId(
      mount(<HeadingRow title="X" actions={[{ label: 'Add', renderIcon: () => null, onPress: () => {} }]} />),
      'heading-row',
    )[0].props.style);
    const need = 32 + 2 * (bare.paddingVertical || 0);
    expect(bare.minHeight).toBeGreaterThanOrEqual(need);
    expect(bare.minHeight).toBe(withActions.minHeight);
    expect(bare.paddingHorizontal).toBeUndefined();
  });

  it('draws a round button per action, a note and children', () => {
    const actions = [
      { label: 'Add', renderIcon: () => null, onPress: () => {} },
      { label: 'Requests, 2 waiting', renderIcon: () => null, onPress: () => {}, badge: 2 },
    ];
    const tree = mount(
      <HeadingRow title="X" note="3 people" actions={actions}><Text style={{ color: '#000' }}>extra</Text></HeadingRow>,
    );
    expect(byId(tree, 'round-icon-button')).toHaveLength(2);
    expect(byLabel(tree, 'Requests, 2 waiting')).toBeTruthy();
    const text = textOf(tree.root);
    expect(text).toContain('3 people');
    expect(text).toContain('extra');
    expect(flat(byId(tree, 'heading-row-note')[0].props.style).color).toBeTruthy();
  });

  it('draws no round buttons by default', () => {
    expect(byId(mount(<HeadingRow title="X" />), 'round-icon-button')).toHaveLength(0);
  });
});

// 110 T009 fix round 1: a right-edge icon's name is held to its right edge.
describe('right-edge icon names (110 T009)', () => {
  beforeEach(() => { mockLook = 'white'; });
  const longPress = (tree) => act(() => { tree.root.findAllByType(RoundIconButton).forEach((b) => b.findByProps({ testID: 'round-icon-button' }).props.onLongPress()); });
  const nameStyle = (tree) => flat(byId(tree, 'frame-icon-name')[0].props.style);
  const icon = () => null;

  it('UnderlineTabs trailing button passes nameAlign end', () => {
    const tabs = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }];
    const tree = mount(<UnderlineTabs tabs={tabs} activeId="a" onChange={() => {}} trailing={{ label: 'Filter', renderIcon: icon, onPress: () => {} }} />);
    expect(tree.root.findByType(RoundIconButton).props.nameAlign).toBe('end');
    longPress(tree);
    expect(nameStyle(tree).right).toBe(0);
  });

  it('HeadingRow: the last action is end-aligned by default, others centred, own setting wins', () => {
    const tree = mount(<HeadingRow title="T" actions={[{ label: 'One', renderIcon: icon, onPress: () => {} }, { label: 'Two', renderIcon: icon, onPress: () => {} }]} />);
    const [a, b] = tree.root.findAllByType(RoundIconButton);
    expect(a.props.nameAlign).toBeUndefined();
    expect(b.props.nameAlign).toBe('end');
    const own = mount(<HeadingRow title="T" actions={[{ label: 'One', renderIcon: icon, onPress: () => {}, nameAlign: 'center' }]} />);
    expect(own.root.findByType(RoundIconButton).props.nameAlign).toBe('center');
    longPress(tree);
    expect(byId(tree, 'frame-icon-name').map((n) => flat(n.props.style).right)).toEqual([undefined, 0]);
  });
});

// 110 final review fix 2: zIndex orders siblings only, so the heading row's root stacks above the
// content drawn after it, or an action's long-press name is hidden under that content on native.
describe('HeadingRow stacks above what follows (110 final review fix 2)', () => {
  beforeEach(() => { mockLook = 'white'; });
  it('the root carries a zIndex', () => {
    const tree = mount(<HeadingRow title="T" actions={[{ label: 'One', renderIcon: () => null, onPress: () => {} }]} />);
    expect(flat(byId(tree, 'heading-row')[0].props.style).zIndex).toBeGreaterThan(0);
  });
});

// 110 final review fix 4 (FR-015): the Filter button while on (the filled circle) also shows its
// name while held, held to its right edge and drawn outside the touchable.
describe('the active Filter button\'s long-press name (110 final review fix 4)', () => {
  beforeEach(() => { mockLook = 'white'; });
  const tabs = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }];
  const names = (node) => node.findAll((n) => n.props.testID === 'frame-icon-name' && typeof n.type === 'string');
  const btn = (tree) => tree.root.find((n) => n.props.testID === 'round-icon-button' && typeof n.type !== 'string');

  it('long press shows "Filter" at the right edge until released; a tap still filters', () => {
    const onPress = jest.fn();
    const tree = mount(<UnderlineTabs tabs={tabs} activeId="a" onChange={() => {}} trailing={{ label: 'Filter', renderIcon: () => null, onPress, active: true }} />);
    expect(names(tree.root)).toHaveLength(0);
    act(() => { btn(tree).props.onLongPress(); });
    expect(names(tree.root)).toHaveLength(1);
    expect(names(tree.root)[0].findByType(Text).props.children).toBe('Filter');
    expect(flat(names(tree.root)[0].props.style).right).toBe(0);
    expect(names(btn(tree))).toHaveLength(0);
    act(() => { btn(tree).props.onPressOut(); });
    expect(names(tree.root)).toHaveLength(0);
    act(() => { btn(tree).props.onPress(); });
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(names(tree.root)).toHaveLength(0);
  });
});

// 111 T004: optional props on the shared frame pieces. Off by default, so every case above stays as is.
describe.each(['white', 'dark'])('111 T004 UnderlineTabs large (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const panel = () => screenStyleColours(look).panel;
  const t = [{ id: 'a', label: 'Branch' }, { id: 'b', label: 'Everyone' }];

  it('draws 15/20 text, the chosen tab semibold with a 2pt accent line, minHeight 48 and no hitSlop', () => {
    const tree = mount(<UnderlineTabs large tabs={t} activeId="a" onChange={() => {}} />);
    const chosenLabel = flat(byId(tree, 'underline-tab-label-a')[0].props.style);
    const otherLabel = flat(byId(tree, 'underline-tab-label-b')[0].props.style);
    expect(chosenLabel).toMatchObject({ fontSize: 15, lineHeight: 20, fontWeight: '600', color: panel().text });
    expect(otherLabel).toMatchObject({ fontSize: 15, lineHeight: 20, fontWeight: '400' });
    const chosen = byId(tree, 'underline-tab-a')[0];
    const other = byId(tree, 'underline-tab-b')[0];
    expect(flat(chosen.props.style)).toMatchObject({ minHeight: 48, borderBottomWidth: 2, borderBottomColor: panel().strong });
    expect(flat(other.props.style)).toMatchObject({ minHeight: 48, borderBottomWidth: 2 });
    expect(chosen.props.hitSlop).toBeUndefined();
  });

  it('without the prop is unchanged (13px, 2.5 line, bold chosen, hit slop)', () => {
    const tree = mount(<UnderlineTabs tabs={t} activeId="a" onChange={() => {}} />);
    expect(flat(byId(tree, 'underline-tab-label-a')[0].props.style)).toMatchObject({ fontSize: 13, fontWeight: '700' });
    expect(flat(byId(tree, 'underline-tab-a')[0].props.style)).toMatchObject({ borderBottomWidth: 2.5, minHeight: 32 });
    expect(byId(tree, 'underline-tab-a')[0].props.hitSlop).toBeTruthy();
  });
});

describe.each(['android', 'ios'])('111 T004 RoundIconButton iconSize and platformTarget (%s)', (os) => {
  const Platform = require('react-native').Platform;
  const original = Platform.OS;
  beforeEach(() => { mockLook = 'white'; Platform.OS = os; });
  afterEach(() => { Platform.OS = original; });

  it('iconSize sets the glyph size', () => {
    let given;
    const tree = mount(<RoundIconButton label="Add" iconSize={20} renderIcon={(p) => { given = p; return <Text style={{ color: '#000' }}>i</Text>; }} onPress={() => {}} />);
    expect(given.size).toBe(20);
    expect(flat(byId(tree, 'round-icon-button')[0].props.style)).toMatchObject({ width: 32, height: 32 });
  });

  it('platformTarget gives a hit area of 44 on iOS and 48 on Android', () => {
    const tree = mount(<RoundIconButton label="Add" platformTarget renderIcon={() => <Text style={{ color: '#000' }}>i</Text>} onPress={() => {}} />);
    const t = touch(press(tree, 'round-icon-button'));
    expect(t).toEqual({ w: os === 'ios' ? 44 : 48, h: os === 'ios' ? 44 : 48 });
  });

  it('without the props the icon is 18 and the touch area 44 on both', () => {
    let given;
    const tree = mount(<RoundIconButton label="Add" renderIcon={(p) => { given = p; return <Text style={{ color: '#000' }}>i</Text>; }} onPress={() => {}} />);
    expect(given.size).toBe(18);
    expect(touch(press(tree, 'round-icon-button'))).toEqual({ w: 44, h: 44 });
  });
});

describe.each(['white', 'dark'])('111 T004 HeadingRow plain (%s)', (look) => {
  beforeEach(() => { mockLook = look; });

  it('draws the title 15/20 semibold in primary text, sentence case, minHeight 48', () => {
    const tree = mount(<HeadingRow plain title="Your family" />);
    expect(flat(byId(tree, 'heading-row-title')[0].props.style)).toMatchObject({
      fontSize: 15, lineHeight: 20, fontWeight: '600', color: screenStyleColours(look).panel.text,
    });
    expect(flat(byId(tree, 'heading-row-title')[0].props.style).textTransform).toBeUndefined();
    expect(flat(byId(tree, 'heading-row-title')[0].props.style).letterSpacing).toBeUndefined();
    expect(flat(byId(tree, 'heading-row')[0].props.style).minHeight).toBe(48);
  });

  it('without the prop keeps the capitals and the 40 row', () => {
    const tree = mount(<HeadingRow title="Your family" />);
    expect(flat(byId(tree, 'heading-row-title')[0].props.style)).toMatchObject({ fontSize: 10.5, textTransform: 'uppercase' });
    expect(flat(byId(tree, 'heading-row')[0].props.style).minHeight).toBe(40);
  });
});
