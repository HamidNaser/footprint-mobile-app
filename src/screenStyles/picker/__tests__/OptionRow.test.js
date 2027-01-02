/**
 * 111 final review -- OptionRow's screen reader label: with a `note`, the help line is read too
 * ("<label>, <note>[, in use]"); without one the label is exactly as before. Framed and plain rows.
 */
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import OptionRow from '../OptionRow';
import { LookProvider } from '../../../theme/LookProvider';

global.IS_REACT_ACT_ENVIRONMENT = true;

const FRAMED = { row: '#fff', c: '#000', rowLine: '#ccc', text: '#111' };
const labelOf = (props) => {
  let tree;
  act(() => {
    tree = renderer.create(
      <LookProvider initialLook="white">
        <OptionRow rowTestID="row" inUseTestID="in-use" label="Elegant family cards" onPress={() => {}} {...props} />
      </LookProvider>,
    );
  });
  const row = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'row')[0];
  const label = row.props.accessibilityLabel;
  act(() => tree.unmount());
  return label;
};

describe.each([['framed', FRAMED], ['plain', undefined]])('OptionRow label (%s)', (_n, framed) => {
  it('with a note reads the note after the name, then "in use"', () => {
    expect(labelOf({ framed, note: 'Framed family groups', inUse: true, selected: true }))
      .toBe('Elegant family cards, Framed family groups, in use');
    expect(labelOf({ framed, note: 'Framed family groups' })).toBe('Elegant family cards, Framed family groups');
  });

  it('without a note the label is exactly as before', () => {
    expect(labelOf({ framed, inUse: true, selected: true })).toBe('Elegant family cards, in use');
    expect(labelOf({ framed })).toBe('Elegant family cards');
  });
});
