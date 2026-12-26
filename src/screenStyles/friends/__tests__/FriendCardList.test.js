// 092 T005: the New Friends List (FR-006, FR-007, FR-024). One frame `Card` per friend in the order
// given (today's), `selected` when highlighted, with the FriendEntry top row; below it, lined up
// under the name, "Lives in X", "Born X", "Went to X", "Works at X" for the values present only,
// 11px muted text in the frame colour, no icons. Tapping a card opens the journal through
// `onFriendPress` (which highlights it); the star and dots do only their own action. 5 between
// cards. A slot (`renderUnder`) puts something under an entry (T013's actions). White and Dark.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';
import StarButton from '../../../components/StarButton';

let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));

const { FriendCardList } = require('../FriendCardList');

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const styleOf = (node) => StyleSheet.flatten(node.props.style);
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
// The pressable components themselves (their onPress), not the host views they render.
const pressers = (t, id) => t.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === id && typeof n.props.onPress === 'function');

const PRIYA = {
  id: 'u-priya', name: 'Priya Shah', avatar: null, location: 'Seattle', birthday: 'March 4', education: 'MIT', work: 'Microsoft',
};
const JAFAR = {
  id: 'u-jafar', name: 'Jafar Ahmad AbuHejleh', avatar: null, location: 'Austin', birthday: null, education: 'University of Jordan', work: 'Microsoft',
};
const LINA = {
  id: 'u-lina', name: 'Lina Haddad', avatar: null, location: 'Amman', birthday: '', education: 'University of Jordan', work: null,
};
const NOBODY = { id: 'u-none', name: 'Sam Lee', avatar: null };
const FRIENDS = [PRIYA, JAFAR, LINA];

const linesOf = (card) => card.findAll((n) => typeof n.type === 'string' && n.props.testID === 'friend-detail-line')
  .map((n) => textOf(n));

describe.each(['white', 'dark'])('FriendCardList (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const panel = () => screenStyleColours(look, mockCover).panel;

  it('one frame card per friend, in the order given', () => {
    const t = mount(<FriendCardList friends={FRIENDS} />);
    const cards = hosts(t, 'frame-card');
    expect(cards).toHaveLength(3);
    const names = hosts(t, 'new-person-name').map(textOf);
    expect(names).toEqual(['Priya Shah', 'Jafar Ahmad AbuHejleh', 'Lina Haddad']);
    cards.forEach((card) => expect(card.findAll((n) => n.props.testID === 'new-person-row' && typeof n.type === 'string')).toHaveLength(1));
    // No card inside a card.
    cards.forEach((card) => expect(card.findAll((n) => n.props.testID === 'frame-card' && typeof n.type === 'string')).toHaveLength(1));
  });

  it('the detail lines present only, worded as today, no icons', () => {
    const t = mount(<FriendCardList friends={[...FRIENDS, NOBODY]} />);
    const cards = hosts(t, 'frame-card');
    expect(linesOf(cards[0])).toEqual(['Lives in Seattle', 'Born March 4', 'Went to MIT', 'Works at Microsoft']);
    expect(linesOf(cards[1])).toEqual(['Lives in Austin', 'Went to University of Jordan', 'Works at Microsoft']);
    expect(linesOf(cards[2])).toEqual(['Lives in Amman', 'Went to University of Jordan']);
    expect(linesOf(cards[3])).toEqual([]);
    expect(hosts(t, 'friend-detail-lines')).toHaveLength(3);
    // No icon in the details: nothing but Text and View inside.
    hosts(t, 'friend-detail-lines').forEach((box) => {
      box.findAll((n) => typeof n.type === 'string').forEach((n) => expect(['View', 'Text']).toContain(n.type));
    });
  });

  it('details: 11px muted in the frame text colour, below the top row, lined up under the name', () => {
    const t = mount(<FriendCardList friends={[PRIYA]} />);
    const row = hosts(t, 'new-person-row')[0];
    const box = hosts(t, 'friend-detail-lines')[0];
    // Below the whole top row: the row's children area, after the line holding circle and name.
    const kids = row.children;
    expect(kids[kids.length - 1].findAll((n) => n === box)).toHaveLength(1);
    expect(kids[0].findAll((n) => n.props.testID === 'new-person-name' && typeof n.type === 'string')).toHaveLength(1);
    // 8 (row padding) + 32 (circle) + 9 (gap): the name's left edge, the brief's 40 past the circle.
    expect(styleOf(box).paddingLeft).toBe(49);
    hosts(t, 'friend-detail-line').forEach((line) => {
      const s = styleOf(line);
      expect(s.fontSize).toBe(11);
      expect(s.color).toBe(panel().text);
      expect(s.opacity).toBeLessThan(1);
    });
  });

  it('5 between cards, 8px corners', () => {
    const t = mount(<FriendCardList friends={FRIENDS} />);
    hosts(t, 'frame-card').forEach((card) => {
      expect(styleOf(card).marginBottom).toBe(5);
      expect(styleOf(card).borderRadius).toBe(8);
    });
  });

  it('tap opens the journal with the friend; the highlighted card is selected', () => {
    const onFriendPress = jest.fn();
    const t = mount(<FriendCardList friends={FRIENDS} onFriendPress={onFriendPress} />);
    act(() => { pressers(t, 'new-person-press')[1].props.onPress(); });
    expect(onFriendPress).toHaveBeenCalledWith(JAFAR);

    // The screen sets selectedFriend in onFriendPress; it comes back highlighted.
    act(() => { t.update(<FriendCardList friends={FRIENDS} onFriendPress={onFriendPress} selectedFriend={JAFAR} />); });
    const cards = hosts(t, 'frame-card');
    expect(styleOf(cards[1])).toMatchObject({ backgroundColor: panel().selected, borderColor: panel().strongEdge });
    expect(styleOf(cards[0]).backgroundColor).toBeUndefined();
    expect(styleOf(cards[0]).borderColor).toBe(panel().line);
    expect(hosts(t, 'new-person-press')[1].props.accessibilityState).toEqual({ selected: true });
    expect(hosts(t, 'new-person-press')[0].props.accessibilityState).toEqual({ selected: false });
    // One highlight only: the row draws no second surface inside the selected card.
    const row = hosts(t, 'new-person-row')[1];
    expect(styleOf(row) || {}).not.toHaveProperty('backgroundColor');
  });

  it('a tap on the detail lines opens the journal too, one button per friend for screen readers', () => {
    const onFriendPress = jest.fn();
    const t = mount(<FriendCardList friends={FRIENDS} onFriendPress={onFriendPress} />);
    const details = pressers(t, 'friend-detail-lines');
    expect(details).toHaveLength(3);
    act(() => { details[2].props.onPress(); });
    expect(onFriendPress).toHaveBeenCalledWith(LINA);
    hosts(t, 'friend-detail-lines').forEach((box) => {
      expect(box.props.importantForAccessibility).toBe('no');
      expect(box.props.accessible).toBe(false);
    });
  });

  it('each detail line keeps to one line, as Classic', () => {
    const t = mount(<FriendCardList friends={[PRIYA]} />);
    hosts(t, 'friend-detail-line').forEach((line) => expect(line.props.numberOfLines).toBe(1));
  });

  it('star and dots do only their own action', () => {
    const onFriendPress = jest.fn();
    const onDots = jest.fn();
    const toggle = jest.fn();
    const starFor = jest.fn((userId, name, style, glyphStyle) => (
      <StarButton starred={false} name={name} style={style} glyphStyle={glyphStyle} onPress={() => toggle(userId)} />
    ));
    const t = mount(<FriendCardList friends={FRIENDS} onFriendPress={onFriendPress} onDots={onDots} starFor={starFor} />);
    const star = t.root.findAll((n) => n.props.accessibilityLabel === 'Add Lina Haddad to Favorites' && n.props.onPress)[0];
    act(() => { star.props.onPress(); });
    expect(toggle).toHaveBeenCalledWith('u-lina');
    act(() => { pressers(t, 'new-person-dots')[0].props.onPress(); });
    expect(onDots).toHaveBeenCalledWith(PRIYA);
    expect(onFriendPress).not.toHaveBeenCalled();
    const glyph = t.root.findAll((n) => n.type === Text && textOf(n) === '☆')[0];
    expect(styleOf(glyph)).toMatchObject({ fontSize: 17, color: panel().text });
  });

  it('renderUnder puts content under that entry, after its details', () => {
    const renderUnder = (friend) => (friend.id === 'u-jafar' ? <View testID="under-jafar" /> : null);
    const t = mount(<FriendCardList friends={FRIENDS} renderUnder={renderUnder} />);
    const cards = hosts(t, 'frame-card');
    expect(cards[1].findAll((n) => n.props.testID === 'under-jafar' && typeof n.type === 'string')).toHaveLength(1);
    expect(cards[0].findAll((n) => n.props.testID === 'under-jafar')).toHaveLength(0);
    const row = hosts(t, 'new-person-row')[1];
    const order = row.findAll((n) => typeof n.type === 'string' && ['friend-detail-lines', 'under-jafar'].includes(n.props.testID))
      .map((n) => n.props.testID);
    expect(order).toEqual(['friend-detail-lines', 'under-jafar']);
  });

  it('every Text sets a colour', () => {
    const t = mount(<FriendCardList friends={FRIENDS} />);
    t.root.findAll((n) => n.type === Text).forEach((n) => expect(styleOf(n).color).toBeTruthy());
  });

  it('each friend button speaks the name and every detail line', () => {
    const t = mount(<FriendCardList friends={[PRIYA, NOBODY]} onFriendPress={() => {}} />);
    const buttons = pressers(t, 'new-person-press');
    expect(buttons[0].props.accessibilityLabel).toBe('Priya Shah');
    expect(buttons[0].props.accessibilityHint).toBe('Lives in Seattle, Born March 4, Went to MIT, Works at Microsoft');
    const last = buttons[buttons.length - 1];
    expect(last.props.accessibilityLabel).toBe('Sam Lee');
    expect(last.props.accessibilityHint).toBeUndefined();
  });

  it('the detail Text pieces are hidden from screen readers', () => {
    const t = mount(<FriendCardList friends={[PRIYA]} />);
    const lines = hosts(t, 'friend-detail-line');
    expect(lines).toHaveLength(4);
    lines.forEach((n) => {
      expect(n.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(n.props.accessibilityElementsHidden).toBe(true);
    });
  });
});
