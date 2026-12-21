/** 075 T015 -- the group picture list, initials and unknown-key rule (FR-001, 002, 015). */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  const make = (family) => (props) => ReactLib.createElement(T, { testID: `icon-${family}-${props.name}` });
  return { Ionicons: make('ion'), MaterialCommunityIcons: make('mci') };
});

import { EMOJI_PICTURES, ICON_PICTURES, initials, parsePicture } from '../groupPictures';
import GroupPicture from '../GroupPicture';

const CONTRACT_EMOJI = ['house', 'family', 'heart', 'tree', 'books', 'coffee', 'party', 'soccer', 'music', 'plane', 'pizza', 'dog', 'cat',
  'sunflower', 'star', 'cake', 'search', 'beach', 'palette', 'gamepad', 'bicycle', 'graduation', 'yarn', 'globe', 'boot',
  'wine', 'film', 'rainbow', 'fire', 'clover'];
const CONTRACT_ICONS = ['people', 'heart', 'home', 'book', 'paw', 'restaurant', 'ball', 'music', 'plane', 'leaf',
  'camera', 'graduation', 'briefcase', 'cup', 'star', 'sprout'];

describe('the list equals the contract', () => {
  it('has the 30 emoji keys in order', () => {
    expect(EMOJI_PICTURES.map((e) => e.key)).toEqual(CONTRACT_EMOJI.map((n) => `emoji:${n}`));
    EMOJI_PICTURES.forEach((e) => expect(e.glyph.length).toBeGreaterThan(0));
  });
  it('has the 16 icon keys in order', () => {
    expect(ICON_PICTURES.map((e) => e.key)).toEqual(CONTRACT_ICONS.map((n) => `icon:${n}`));
    ICON_PICTURES.forEach((e) => expect(e.name).toBeTruthy());
  });
  it('uses the standard glyphs', () => {
    const g = Object.fromEntries(EMOJI_PICTURES.map((e) => [e.key, e.glyph]));
    expect(g['emoji:house']).toBe('🏠');
    expect(g['emoji:coffee']).toBe('☕');
    expect(g['emoji:family']).toBe('\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'); // as the web
    EMOJI_PICTURES.concat(ICON_PICTURES).forEach((p) => expect(p.label).toBeTruthy());
    expect(g['emoji:clover']).toBe('🍀');
  });
});

describe('initials', () => {
  it.each([
    ['Close family', 'CF'], ['book club night', 'BN'], ['Family', 'F'], ['  spaced   out  ', 'SO'],
    ['\u{1F468}\u200D\u{1F469}\u200D\u{1F467} Fam', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}F'],
    ['\u{1F44D}\u{1F3FD} Thumbs', '\u{1F44D}\u{1F3FD}T'], ['\u{1F1EF}\u{1F1F4} Jordan', '\u{1F1EF}\u{1F1F4}J'],
    ['😀 Fun crew', '😀C'], ['★ Stars', 'S'], ['&&& ???', null], ['', null], [null, null], ['   ', null],
  ])('%j -> %j', (name, expected) => expect(initials(name)).toBe(expected));
});

describe('parsePicture', () => {
  it('reads known keys and treats anything else as initials', () => {
    expect(parsePicture('emoji:house')).toMatchObject({ kind: 'emoji', glyph: '🏠' });
    expect(parsePicture('icon:paw')).toMatchObject({ kind: 'icon' });
    expect(parsePicture('emoji:gone')).toBeNull();
    expect(parsePicture('icon:gone')).toBeNull();
    expect(parsePicture('')).toBeNull();
    expect(parsePicture(null)).toBeNull();
    expect(parsePicture(undefined)).toBeNull();
  });
});

describe('GroupPicture', () => {
  const render = (props) => {
    let t;
    act(() => { t = renderer.create(<GroupPicture {...props} />); });
    return t.root;
  };
  const allText = (root) => root.findAllByType(Text).map((n) => [].concat(n.props.children ?? []).join(''));
  it('draws the emoji', () => expect(allText(render({ picture: 'emoji:house', name: 'Close family', size: 40 }))).toContain('🏠'));
  it('draws the icon', () => {
    expect(render({ picture: 'icon:paw', name: 'X' }).findByProps({ testID: 'icon-mci-paw' })).toBeTruthy();
    expect(render({ picture: 'icon:book', name: 'X' }).findByProps({ testID: 'icon-ion-book' })).toBeTruthy();
  });
  it('shows initials by default and for an unknown key, from the current name', () => {
    expect(allText(render({ picture: null, name: 'Close family' }))).toContain('CF');
    expect(allText(render({ picture: 'emoji:retired', name: 'Book club' }))).toContain('BC');
    expect(allText(render({ picture: '', name: 'Renamed group' }))).toContain('RG');
  });
  it('shows the neutral group icon when nothing is drawable', () => {
    expect(render({ picture: null, name: '???' }).findByProps({ testID: 'icon-ion-people' })).toBeTruthy();
  });
  it('is round at the size given', () => {
    const root = render({ picture: null, name: 'A', size: 50 });
    const style = [].concat(root.findByProps({ testID: 'group-picture' }).props.style).flat(3).filter(Boolean).reduce((a, s) => ({ ...a, ...s }), {});
    expect(style).toMatchObject({ width: 50, height: 50, borderRadius: 25 });
  });
});
