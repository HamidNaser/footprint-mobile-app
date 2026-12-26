// 092 T007 (FR-008 to FR-012, FR-021, FR-023): the New Friends Tree. Your card (72 wide, 1.5px
// connector border, 12px corners, circle, name that may wrap, "You"; no "Born", no badge), the
// trunk under it, then one box per place in today's order, each wrapped in its `TreeRow`: header
// (26 circle, name, "1 friend"/"N friends", no chevron; tap opens the group journal), then each
// friend below a 1px rule (`FriendEntry small`: tap opens that friend; star and dots do only their
// own action). A friend in two places is in both boxes. Below the tree, outside the lines, one box:
// "Not in a group (N)", "No school or workplace recorded yet." and those friends. White and Dark.
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';
import { toTreeData, ungroupedFriends } from '../../../utils/friendGroups';

let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));

const { FriendTree } = require('../FriendTree');

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const within = (node, id) => node.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const one = (t, id) => { const found = hosts(t, id); expect(found).toHaveLength(1); return found[0]; };
// The Avatar's initials inside a circle are the shared Avatar's own; leave them out.
const inCircle = (n) => { for (let p = n.parent; p; p = p.parent) if (p.props?.testID === 'initials-circle') return true; return false; };
const ownTexts = (node) => node.findAllByType(Text).filter((n) => !inCircle(n));
const texts = (node) => ownTexts(node).map((n) => textOf(n));
// The pressable components themselves (their onPress), not the host views they render.
const pressers = (node, id) => node.findAll((n) => typeof n.type !== 'string' && n.props.testID === id && typeof n.props.onPress === 'function');

const LINA = { id: 'u-lina', name: 'Lina Haddad', avatar: null, location: 'Amman', education: 'University of Jordan', work: null };
const OMAR = { id: 'u-omar', name: 'Omar S. Nasser', avatar: null, location: null, education: 'University of Jordan', work: null };
const PRIYA = { id: 'u-priya', name: 'Priya Shah', avatar: null, location: 'Seattle', education: 'MIT', work: 'Microsoft' };
const JAFAR = { id: 'u-jafar', name: 'Jafar Ahmad AbuHejleh', avatar: null, location: 'Austin', education: null, work: 'Microsoft' };
const TARIQ = { id: 'u-tariq', name: 'Tariq Al-Mansoor', avatar: null, location: null, education: null, work: 'Contoso' };
const SAM = { id: 'u-sam', name: 'Sam Lee', avatar: null, location: 'Boston' };
const NOEL = { id: 'u-noel', name: 'Noel Park', avatar: null };
const FRIENDS = [LINA, OMAR, PRIYA, JAFAR, TARIQ, SAM, NOEL];
const VIEWER = { name: 'Hamid Naser', avatarUrl: null, birthYear: 1965 };

const render = (props = {}) => {
  const friends = props.friends || FRIENDS;
  return mount(
    <FriendTree
      treeData={toTreeData(friends, VIEWER)}
      ungrouped={ungroupedFriends(friends)}
      {...props}
    />,
  );
};

const boxes = (t) => hosts(t, 'friends-tree-box');
const boxNamed = (t, name) => boxes(t).find((b) => texts(b).includes(name));
const rowsIn = (box) => within(box, 'friends-tree-friend');

describe.each(['white', 'dark'])('FriendTree (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const colours = () => screenStyleColours(look, mockCover);
  const panel = () => colours().panel;

  it('your card: 72 wide, 1.5px connector border, 12px corners, circle, name and "You"; no Born, no badge', () => {
    const t = render();
    const card = one(t, 'friends-tree-you');
    const s = styleOf(card);
    expect(s.width).toBe(72);
    expect(s.borderWidth).toBe(1.5);
    expect(s.borderRadius).toBe(12);
    expect(s.borderColor).toBe(panel().connector);
    expect(within(card, 'initials-circle')).toHaveLength(1);
    const words = texts(card);
    expect(words).toEqual(['Hamid Naser', 'You']);
    // The name may wrap: no line limit.
    const name = card.findAllByType(Text).find((n) => textOf(n) === 'Hamid Naser');
    expect(name.props.numberOfLines).toBeUndefined();
    expect(texts(t.root).some((w) => /Born/.test(w))).toBe(false);
    ownTexts(card).forEach((n) => expect(styleOf(n).color).toBe(panel().text));
  });

  it('the trunk sits under your card, then one tree row per place, in today\'s order', () => {
    const t = render();
    one(t, 'friends-tree-trunk');
    const rows = hosts(t, 'friends-tree-row');
    expect(rows.map((r) => texts(within(r, 'friends-tree-box')[0])[0]))
      .toEqual(['University of Jordan', 'MIT', 'Microsoft', 'Contoso']);
    // Category icons on the first place of each kind only; the upright stops on the last row.
    expect(hosts(t, 'friends-tree-category').map((c) => c.props.accessibilityLabel)).toEqual(['Education', 'Work']);
    expect(hosts(t, 'friends-tree-upright-last')).toHaveLength(1);
  });

  it('2 schools and 2 workplaces: four boxes, each with a 26 circle, the name and "N friends", no chevron', () => {
    const t = render();
    expect(boxes(t)).toHaveLength(4);
    const uj = boxNamed(t, 'University of Jordan');
    const header = within(uj, 'friends-tree-box-header')[0];
    expect(texts(header)).toEqual(['University of Jordan', '2 friends']);
    const circle = within(header, 'initials-circle')[0];
    expect(styleOf(circle).width).toBe(26);
    expect(texts(boxNamed(t, 'Contoso'))[1]).toBe('1 friend');
    expect(hosts(t, 'new-person-chevron')).toHaveLength(0);
    boxes(t).forEach((b) => {
      const s = styleOf(within(b, 'frame-card')[0]);
      expect(s.borderWidth).toBe(1);
      expect(s.borderRadius).toBe(8);
      expect(s.borderColor).toBe(panel().line);
      expect(s.shadowOpacity).toBe(colours().shadow.shadowOpacity);
    });
  });

  it('every friend row in a box sits below a 1px rule in the line colour, with a 26 circle and the location', () => {
    const t = render();
    const uj = boxNamed(t, 'University of Jordan');
    const rows = rowsIn(uj);
    expect(rows).toHaveLength(2);
    rows.forEach((r) => {
      const s = styleOf(r);
      expect(s.borderTopWidth).toBe(1);
      expect(s.borderTopColor).toBe(panel().line);
      expect(styleOf(within(r, 'initials-circle')[0]).width).toBe(26);
    });
    expect(texts(rows[0])).toEqual(['Lina Haddad', 'Amman']);
    expect(texts(rows[1])).toEqual(['Omar S. Nasser']);
  });

  it('tapping a box header opens the group journal with that place', () => {
    const onOrgPress = jest.fn();
    const onFriendPress = jest.fn();
    const t = render({ onOrgPress, onFriendPress });
    const ms = boxNamed(t, 'Microsoft');
    const header = pressers(ms, 'new-person-press').find((p) => p.props.accessibilityLabel.startsWith('Microsoft'));
    expect(header.props.accessibilityLabel).toBe('Microsoft, 2 friends');
    act(() => { header.props.onPress(); });
    expect(onOrgPress).toHaveBeenCalledTimes(1);
    expect(onOrgPress.mock.calls[0][0]).toMatchObject({ id: 'work:microsoft', name: 'Microsoft' });
    expect(onOrgPress.mock.calls[0][0].friends.map((f) => f.id)).toEqual(['u-priya', 'u-jafar']);
    expect(onFriendPress).not.toHaveBeenCalled();
  });

  it('tapping a friend opens that friend; star and dots open nothing else', () => {
    const onOrgPress = jest.fn();
    const onFriendPress = jest.fn();
    const onDots = jest.fn();
    const onStar = jest.fn();
    const starFor = jest.fn((id, name, style) => <Text key="s" testID="star" onPress={onStar} style={[style, { color: panel().text }]}>*</Text>);
    const t = render({ onOrgPress, onFriendPress, onDots, starFor });
    const row = rowsIn(boxNamed(t, 'Contoso'))[0];
    act(() => { pressers(row, 'new-person-press')[0].props.onPress(); });
    expect(onFriendPress).toHaveBeenCalledWith(TARIQ);
    expect(onOrgPress).not.toHaveBeenCalled();

    onFriendPress.mockClear();
    act(() => { pressers(row, 'new-person-dots')[0].props.onPress(); });
    expect(onDots).toHaveBeenCalledWith(TARIQ, 'work:contoso');
    const star = row.findAll((n) => n.props.testID === 'star' && typeof n.props.onPress === 'function')[0];
    act(() => { star.props.onPress(); });
    expect(onStar).toHaveBeenCalledTimes(1);
    expect(onFriendPress).not.toHaveBeenCalled();
    expect(onOrgPress).not.toHaveBeenCalled();
    expect(starFor).toHaveBeenCalledWith('u-tariq', 'Tariq Al-Mansoor', expect.anything(), expect.objectContaining({ fontSize: 17, color: panel().text }));
  });

  it('a friend in two places appears in both boxes', () => {
    const t = render();
    const inMit = texts(rowsIn(boxNamed(t, 'MIT'))[0])[0];
    const inMs = rowsIn(boxNamed(t, 'Microsoft')).map((r) => texts(r)[0]);
    expect(inMit).toBe('Priya Shah');
    expect(inMs).toContain('Priya Shah');
  });

  it('a box of 30: every friend drawn, the box still the last row', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `u-${i}`, name: `Friend ${i}`, avatar: null, work: 'Big Co' }));
    const t = render({ friends: many });
    expect(boxes(t)).toHaveLength(1);
    expect(texts(boxes(t)[0])[1]).toBe('30 friends');
    expect(rowsIn(boxes(t)[0])).toHaveLength(30);
    expect(hosts(t, 'friends-tree-upright-last')).toHaveLength(1);
    expect(hosts(t, 'friends-tree-upright')).toHaveLength(0);
  });

  it('the selected friend is highlighted in its rows', () => {
    const t = render({ selectedFriend: PRIYA, onFriendPress: jest.fn() });
    const selected = hosts(t, 'new-person-press').filter((p) => p.props.accessibilityState?.selected);
    expect(selected.map((p) => p.props.accessibilityLabel)).toEqual(['Priya Shah, Seattle', 'Priya Shah, Seattle']);
  });

  it('below the tree, outside the lines: one box "Not in a group (N)" with the hint and those friends', () => {
    const onFriendPress = jest.fn();
    const t = render({ onFriendPress });
    const box = one(t, 'friends-tree-ungrouped');
    // Not inside any tree row.
    hosts(t, 'friends-tree-row').forEach((r) => expect(within(r, 'friends-tree-ungrouped')).toHaveLength(0));
    const words = texts(box);
    expect(words.slice(0, 2)).toEqual(['Not in a group (2)', 'No school or workplace recorded yet.']);
    const rows = rowsIn(box);
    expect(rows.map((r) => texts(r)[0])).toEqual(['Sam Lee', 'Noel Park']);
    rows.forEach((r) => expect(styleOf(r).borderTopWidth).toBe(1));
    const s = styleOf(within(box, 'frame-card')[0]);
    expect(s.borderWidth).toBe(1);
    expect(s.borderRadius).toBe(8);
    expect(s.borderColor).toBe(panel().line);
    ownTexts(box).forEach((n) => expect(styleOf(n).color).toBe(panel().text));
    act(() => { pressers(rows[0], 'new-person-press')[0].props.onPress(); });
    expect(onFriendPress).toHaveBeenCalledWith(SAM);
  });

  it('no ungrouped friends: no "Not in a group" box', () => {
    const t = render({ friends: [LINA, PRIYA] });
    expect(hosts(t, 'friends-tree-ungrouped')).toHaveLength(0);
  });

  it('renderUnder puts something under the right entry, keyed by place', () => {
    const renderUnder = jest.fn((friend, place) => (
      <Text key="u" testID="under" style={{ color: panel().text }}>{`${friend.id}@${place}`}</Text>
    ));
    const t = render({ renderUnder });
    const priyaInMs = rowsIn(boxNamed(t, 'Microsoft')).find((r) => texts(r)[0] === 'Priya Shah');
    expect(texts(priyaInMs)).toContain('u-priya@work:microsoft');
    const sam = rowsIn(one(t, 'friends-tree-ungrouped'))[0];
    expect(texts(sam)).toContain('u-sam@ungrouped');
  });

  it('every Text sets a colour, and the colours are the frame\'s', () => {
    const t = render({ starFor: () => null });
    ownTexts(t.root).forEach((n) => expect(styleOf(n).color).toBe(panel().text));
  });
});
