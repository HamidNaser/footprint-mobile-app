// 088 T012 fix: the shared New form parts. White and Dark.
import React from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';

let mockLook = 'white';
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));

const { InlineSelect, Label, TextField } = require('../formKit');

global.IS_REACT_ACT_ENVIRONMENT = true;
const flat = (n) => StyleSheet.flatten(n.props.style);

describe.each(['white', 'dark'])('formKit (%s)', (look) => {
  let tree;
  beforeEach(() => { mockLook = look; });
  afterEach(() => { act(() => tree.unmount()); });
  const mount = (el) => { act(() => { tree = renderer.create(el); }); return tree.root; };

  it('a field is drawn 34 high inside a touch area of at least 44 that focuses the input', () => {
    const root = mount(<TextField testID="f" value="" onChangeText={() => {}} placeholder="Name" />);
    const area = root.findByProps({ testID: 'f-area' });
    expect(flat(area).minHeight).toBeGreaterThanOrEqual(44);
    const box = root.findByType(TextInput).parent.parent;
    expect(flat(box).height).toBe(34);
    // The area press focuses through the ref; without a native node it must not throw.
    expect(() => act(() => { area.props.onPress(); })).not.toThrow();
  });

  it('the select shows the chosen label or placeholder, 12.5px options, expanded state, and picks', () => {
    const onPick = jest.fn();
    const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
    const root = mount(
      <InlineSelect fieldID="s" value="a" options={options} placeholder="Choose" open onToggle={() => {}} onPick={onPick} optionTestID={(v) => `o-${v}`} />,
    );
    expect(root.findByProps({ testID: 's' }).props.accessibilityState.expanded).toBe(true);
    expect(flat(root.findByProps({ testID: 's' })).minHeight).toBeGreaterThanOrEqual(44);
    const beta = root.findAll((n) => n.props.testID === 'o-b' && n.props.onPress)[0];
    expect(flat(beta.findByType(Text)).fontSize).toBe(12.5);
    act(() => { beta.props.onPress(); });
    expect(onPick).toHaveBeenCalledWith('b');
  });

  it('the select shows the placeholder when nothing is chosen', () => {
    const root = mount(
      <InlineSelect fieldID="s" value={null} options={[{ value: 'a', label: 'Alpha' }]} placeholder="Choose" open={false} onToggle={() => {}} onPick={() => {}} optionTestID={(v) => `o-${v}`} />,
    );
    expect(root.findAllByType(Text).map((n) => n.props.children)).toContain('Choose');
    expect(root.findByProps({ testID: 's' }).props.accessibilityState.expanded).toBe(false);
  });

  it('a label is 11.5 semibold', () => {
    const root = mount(<Label>Name</Label>);
    expect(flat(root.findByType(Text))).toMatchObject({ fontSize: 11.5, fontWeight: '600' });
  });
});
