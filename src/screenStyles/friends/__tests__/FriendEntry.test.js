// 092 T004: one friend in New Friends. 088's NewPersonRow (small in the tree): picture else
// initials, name, the location line in the tree only, the star (17px, frame text colour, today's
// "Add X to Favorites" / "Remove X from Favorites"), dots only for a friend with an account and
// "More options for X", touch areas of at least 44. The row, the star and the dots each do only
// their own action; the star can be replaced (the preview). Also the four line icons. White and Dark.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { Circle, Path, Rect } from 'react-native-svg';

import { screenStyleColours } from '../../../theme/screenStyleColours';
import StarButton from '../../../components/StarButton';

let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));

const { FriendEntry } = require('../FriendEntry');
const friendIcons = require('../icons');
const familyIcons = require('../../family/icons');

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const styleOf = (node) => StyleSheet.flatten(node.props.style);
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const byLabel = (t, l) => t.root.findAll((n) => n.props.accessibilityLabel === l && typeof n.type === 'string')[0];

const PRIYA = {
  id: 'u-priya', name: 'Priya Shah', avatar: null, location: 'Seattle', birthday: 'March 4', education: 'MIT', work: 'Microsoft',
};

// As useConnectionStars builds it: starFor(userId, name, style, glyphStyle) -> StarButton.
const makeStarFor = (starred, toggle) => jest.fn((userId, name, style, glyphStyle) => (
  <StarButton starred={starred.has(userId)} name={name} style={style} glyphStyle={glyphStyle} onPress={() => toggle(userId)} />
));

describe.each(['white', 'dark'])('FriendEntry (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const panel = () => screenStyleColours(look, mockCover).panel;

  it('list: 32px circle with initials, the name, no location line', () => {
    const t = mount(<FriendEntry friend={PRIYA} />);
    expect(hosts(t, 'new-person-row')).toHaveLength(1);
    expect(styleOf(hosts(t, 'initials-circle')[0])).toMatchObject({ width: 32, height: 32 });
    expect(JSON.stringify(t.toJSON())).toContain('PS');
    expect(textOf(hosts(t, 'new-person-name')[0])).toBe('Priya Shah');
    expect(hosts(t, 'new-person-lines')).toHaveLength(0);
  });

  it('tree: small (26px) with the location line; none when there is no location', () => {
    const t = mount(<FriendEntry friend={PRIYA} small />);
    expect(styleOf(hosts(t, 'initials-circle')[0])).toMatchObject({ width: 26, height: 26 });
    expect(textOf(hosts(t, 'new-person-lines')[0])).toBe('Seattle');
    const none = mount(<FriendEntry friend={{ ...PRIYA, location: null }} small />);
    expect(hosts(none, 'new-person-lines')).toHaveLength(0);
  });

  it('picture when there is one', () => {
    const t = mount(<FriendEntry friend={{ ...PRIYA, avatar: 'https://img.example/p.png' }} />);
    expect(JSON.stringify(t.toJSON())).toContain('img.example/p.png');
  });

  it('star: today\'s accessible names, 17px in the frame text colour, touch area at least 44', () => {
    const starred = new Set();
    const starFor = makeStarFor(starred, () => {});
    const off = mount(<FriendEntry friend={PRIYA} starFor={starFor} />);
    expect(starFor).toHaveBeenCalledWith('u-priya', 'Priya Shah', expect.anything(), expect.anything());
    const button = byLabel(off, 'Add Priya Shah to Favorites');
    expect(button).toBeTruthy();
    const s = styleOf(button);
    expect(s.minWidth).toBeGreaterThanOrEqual(44);
    expect(s.minHeight).toBeGreaterThanOrEqual(44);
    const glyph = off.root.findAll((n) => n.type === Text && textOf(n) === '☆')[0];
    expect(styleOf(glyph)).toMatchObject({ fontSize: 17, color: panel().text });

    starred.add('u-priya');
    const on = mount(<FriendEntry friend={PRIYA} starFor={makeStarFor(starred, () => {})} />);
    expect(byLabel(on, 'Remove Priya Shah from Favorites')).toBeTruthy();
    const filled = on.root.findAll((n) => n.type === Text && textOf(n) === '★')[0];
    expect(styleOf(filled)).toMatchObject({ fontSize: 17, color: panel().text });
  });

  it('no star while stars are unknown (starFor undefined) or for someone who cannot be starred', () => {
    expect(hosts(mount(<FriendEntry friend={PRIYA} />), 'star-button')).toHaveLength(0);
    expect(hosts(mount(<FriendEntry friend={PRIYA} starFor={() => null} />), 'star-button')).toHaveLength(0);
  });

  it('the star can be replaced (the preview passes a static one)', () => {
    const starFor = jest.fn(() => null);
    const t = mount(<FriendEntry friend={PRIYA} starFor={starFor} star={<View testID="static-star" />} />);
    expect(hosts(t, 'static-star')).toHaveLength(1);
    expect(starFor).not.toHaveBeenCalled();
  });

  it('dots: only for a friend with an account, "More options for X", 44 touch area', () => {
    const onDots = jest.fn();
    const t = mount(<FriendEntry friend={PRIYA} onDots={onDots} />);
    const dots = byLabel(t, 'More options for Priya Shah');
    expect(dots).toBeTruthy();
    expect(styleOf(dots)).toMatchObject({ width: 44, height: 44 });
    const none = mount(<FriendEntry friend={{ ...PRIYA, id: null }} onDots={onDots} />);
    expect(hosts(none, 'new-person-dots')).toHaveLength(0);
  });

  it('row, star and dots each do only their own action', () => {
    const onPress = jest.fn();
    const onDots = jest.fn();
    const toggle = jest.fn();
    const t = mount(<FriendEntry friend={PRIYA} onPress={onPress} onDots={onDots} starFor={makeStarFor(new Set(), toggle)} />);

    act(() => { t.root.findByProps({ testID: 'new-person-press' }).props.onPress(); });
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledWith(PRIYA);
    expect(onDots).not.toHaveBeenCalled();
    expect(toggle).not.toHaveBeenCalled();

    act(() => { t.root.findByProps({ testID: 'star-button' }).props.onPress({ stopPropagation: () => {} }); });
    expect(toggle).toHaveBeenCalledWith('u-priya');
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onDots).not.toHaveBeenCalled();

    act(() => { t.root.findByProps({ testID: 'new-person-dots' }).props.onPress(); });
    expect(onDots).toHaveBeenCalledWith(PRIYA);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it('highlighted when selected; children shown under the row', () => {
    const t = mount(<FriendEntry friend={PRIYA} selected onPress={() => {}}><View testID="under" /></FriendEntry>);
    expect(styleOf(hosts(t, 'new-person-row')[0])).toMatchObject({ backgroundColor: panel().selected, borderColor: panel().strongEdge });
    expect(hosts(t, 'under')).toHaveLength(1);
    expect(t.root.findByProps({ testID: 'new-person-press' }).props.accessibilityState).toEqual({ selected: true });
  });
});

describe('friends icons', () => {
  it('Invite and Requests are 088\'s glyphs, not redrawn', () => {
    expect(friendIcons.InviteIcon).toBe(familyIcons.InviteIcon);
    expect(friendIcons.RequestsIcon).toBe(familyIcons.RequestsIcon);
  });

  it.each([
    ['GraduationCapIcon', 'icon-graduation-cap'],
    ['BriefcaseIcon', 'icon-briefcase'],
  ])('%s: a line icon in the caller\'s colour and size, no fill', (name, testID) => {
    const Icon = friendIcons[name];
    const t = mount(<Icon color="red" size={15} />);
    const svg = t.root.findAll((n) => n.props.testID === testID)[0];
    expect(svg.props.width).toBe(15);
    expect(svg.props.height).toBe(15);
    const strokes = t.root.findAll((n) => [Path, Rect, Circle].includes(n.type));
    expect(strokes.length).toBeGreaterThan(0);
    strokes.forEach((n) => {
      expect(n.props.stroke).toBe('red');
      expect(n.props.fill).toBe('none');
      expect(n.props.strokeLinecap).toBe('round');
    });
  });
});

// 092 T013 (FR-017, SC-002): the person actions sit under the friend, inside the entry, as the
// host's children: 088's NewPersonActions kind "friend" with today's View profile, Remove and Block,
// all enabled. The dots only report the friend; nothing slides over or pops up.
describe.each(['white', 'dark'])('FriendEntry with its inline actions (%s)', (look) => {
  const { Modal } = require('react-native');
  const { NewPersonActions } = require('../../../components/newLook/NewPersonActions');
  const ROWS = [
    { kind: 'viewProfile', enabled: true, reason: null },
    { kind: 'removeFriend', enabled: true, reason: null },
    { kind: 'block', enabled: true, reason: null },
  ];
  beforeEach(() => { mockLook = look; });

  const actionLabels = (t) => {
    const seen = [];
    t.root.findAll((n) => typeof n.type === 'string' && /^person-actions-row-/.test(n.props.testID || ''))
      .forEach((n) => { if (!seen.includes(n.props.accessibilityLabel)) seen.push(n.props.accessibilityLabel); });
    return seen;
  };

  it.each([[false], [true]])('drawn under the row (small %p), in the same entry, with the three rows enabled; no Modal', (small) => {
    const onDots = jest.fn();
    const t = mount(
      <FriendEntry friend={PRIYA} small={small} onDots={onDots}>
        <NewPersonActions person={{ ...PRIYA, userId: PRIYA.id }} kind="friend" rows={ROWS} handlers={{}} onClose={() => {}} />
      </FriendEntry>,
    );
    const [row] = hosts(t, 'new-person-row');
    const [area] = hosts(t, 'person-actions');
    expect(area).toBeTruthy();
    let inRow = false;
    for (let p = area.parent; p; p = p.parent) if (p === row) inRow = true;
    expect(inRow).toBe(true);
    expect(actionLabels(t)).toEqual(['View profile', 'Remove', 'Block']);
    t.root.findAll((n) => typeof n.type === 'string' && /^person-actions-row-/.test(n.props.testID || ''))
      .forEach((n) => expect(n.props.accessibilityState).toEqual({ disabled: false }));
    expect(t.root.findAllByType(Modal)).toHaveLength(0);

    act(() => { t.root.findByProps({ testID: 'new-person-dots' }).props.onPress(); });
    expect(onDots).toHaveBeenCalledWith(PRIYA);
  });
});
