/**
 * 086 T015 (FR-021, FR-038, FR-044; US2-2): the tags above the New Home list.
 *
 * One tag per restriction, as `filterTags` gives them: the option ("Family ✕") and the chosen
 * people ("Sarah, Priya ✕" or "3 people ✕"). Each tag is a button with an accessible name and a
 * 44 touch area; tapping it calls `onRemove(kind)`. Look (FR-038): muted fill, 10px corners,
 * 5px 11px padding, 11px semibold, "✕". No tags: nothing drawn.
 */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: 'white', palette: require('../../../theme/palettes').palettes.white }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));

const { Tags } = require('../Tags');
const { filterTags } = require('../filterModel');
const { screenStyleColours } = require('../../../theme/screenStyleColours');

global.IS_REACT_ACT_ENVIRONMENT = true;

const colours = screenStyleColours('white', '#0066ad');
const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));

let tree;
const mount = (props) => { act(() => { tree = renderer.create(<Tags {...props} />); }); };
const host = (id) => tree.root.find((n) => n.props.testID === id && typeof n.type === 'string');
const all = (id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const pressable = (id) => tree.root.find((n) => n.props.testID === id && typeof n.type !== 'string' && n.props.onPress);
const texts = () => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('Tags (FR-021)', () => {
  it('draws nothing without tags', () => {
    mount({ tags: [], onRemove: jest.fn() });
    expect(tree.toJSON()).toBeNull();
  });

  it('shows the option tag, then the people tag, each with ✕', () => {
    const tags = filterTags({ option: 'family', chosen: ['p-1', 'p-3'], names: { 'p-1': 'Sarah', 'p-3': 'Priya' } });
    mount({ tags, onRemove: jest.fn() });
    expect(all('home-tags')).toHaveLength(1);
    expect(texts()).toEqual(['Family ✕', 'Sarah, Priya ✕']);
  });

  it('three or more people read "N people"', () => {
    mount({ tags: filterTags({ option: 'everyone', chosen: ['a', 'b', 'c'], names: {} }), onRemove: jest.fn() });
    expect(texts()).toEqual(['3 people ✕']);
  });

  it('tapping a tag removes that restriction (onRemove with its kind)', () => {
    const onRemove = jest.fn();
    mount({ tags: [{ kind: 'option', label: 'Friends' }, { kind: 'people', label: 'Sarah' }], onRemove });
    act(() => { pressable('home-tag-option').props.onPress(); });
    expect(onRemove).toHaveBeenLastCalledWith('option');
    act(() => { pressable('home-tag-people').props.onPress(); });
    expect(onRemove).toHaveBeenLastCalledWith('people');
    expect(onRemove).toHaveBeenCalledTimes(2);
  });

  it('each tag is a button with an accessible name and a 44 touch area (FR-044)', () => {
    mount({ tags: [{ kind: 'option', label: 'Favorites' }, { kind: 'people', label: 'Sarah, Priya' }], onRemove: jest.fn() });
    [['option', 'Remove Favorites'], ['people', 'Remove Sarah, Priya']].forEach(([kind, name]) => {
      const tag = pressable(`home-tag-${kind}`);
      expect(tag.props.accessibilityRole).toBe('button');
      expect(tag.props.accessibilityLabel).toBe(name);
      const style = flat(tag.props.style);
      const slop = tag.props.hitSlop;
      expect(style.minHeight + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
      expect(style.minWidth + slop.left + slop.right).toBeGreaterThanOrEqual(44);
    });
  });

  it('looks as FR-038 says: muted fill, 10px corners, 5px 11px, 11px semibold in the frame text colour', () => {
    mount({ tags: [{ kind: 'option', label: 'Family' }], onRemove: jest.fn() });
    expect(flat(host('home-tag-option').props.style)).toMatchObject({
      backgroundColor: colours.panel.mutedPill,
      borderRadius: 10,
      paddingVertical: 5,
      paddingHorizontal: 11,
    });
    expect(flat(host('home-tag-label-option').props.style)).toMatchObject({
      fontSize: 11, fontWeight: '600', color: colours.panel.text,
    });
  });
});
