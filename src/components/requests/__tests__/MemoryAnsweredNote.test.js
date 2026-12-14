jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import MemoryAnsweredNote from '../MemoryAnsweredNote';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });

let tree;
const mount = (props = {}) => {
  act(() => { tree = renderer.create(<MemoryAnsweredNote {...props} />); });
  return tree.root;
};
afterEach(() => { act(() => tree.unmount()); });

describe('MemoryAnsweredNote', () => {
  it('renders nothing when there is no item', () => {
    mount({ item: null });
    expect(tree.toJSON()).toBeNull();
  });

  it('shows "<name> answered your question." with Open', () => {
    const item = { id: 'r1', requestedFrom: { name: 'Karim' } };
    const root = mount({ item });
    expect(texts(root)).toContain('Karim answered your question.');
    expect(texts(root)).toContain('Open');
  });

  it('Open calls onOpen with the item', () => {
    const item = { id: 'r1', requestedFrom: { name: 'Karim' } };
    const onOpen = jest.fn();
    const root = mount({ item, onOpen });
    act(() => byId(root, 'memory-answered-note-open-r1').props.onPress());
    expect(onOpen).toHaveBeenCalledWith(item);
  });

  it('close calls onClose with the item', () => {
    const item = { id: 'r1', requestedFrom: { name: 'Karim' } };
    const onClose = jest.fn();
    const root = mount({ item, onClose });
    act(() => byId(root, 'memory-answered-note-close-r1').props.onPress());
    expect(onClose).toHaveBeenCalledWith(item);
  });
});
