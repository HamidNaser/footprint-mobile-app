/**
 * 053 T017 fix: nothing on the phone ever opened `ShareMemorySheet` -- the sheet itself was
 * fully built and tested (`ShareMemorySheet.test.js`), but no task wired a tap to it anywhere,
 * so "share a memory" was unreachable from a real screen. The share icon on `MemoryDetailModal`
 * was a bare `Ionicons`, not even wrapped in a `Touchable` -- unlike the Ask/Record pills beside
 * it, which do call back into the screen.
 *
 * This covers exactly the gap: tapping the share icon opens the sheet, the sheet shows the
 * memory it was opened for, and closing it dismisses it again. It also checks the sheet's own
 * "Then & Now" action reuses `MemoryDetailModal`'s existing `onThenNow` hand-off rather than a
 * second, duplicate handler.
 */
jest.mock('../../media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props) => ReactLib.createElement(View, { testID: 'derivative-image', ...props }),
  };
});

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import MemoryDetailModal from '../MemoryDetailModal';

global.IS_REACT_ACT_ENVIRONMENT = true;

const memory = {
  id: 'm1',
  entryId: 'm1',
  author: { id: 'u1', name: 'Sam', firstName: 'Sam', relationship: 'friend', avatar: null },
  media: [{ id: 'media-1', uri: 'x' }],
  caption: 'A day at the lake',
  year: 2019,
  date: '2019-06-01',
  isCurrentUser: false,
};

const byId = (root, id) => root.findAllByProps({ testID: id });
const pressable = (root, id) => byId(root, id).find((n) => typeof n.props?.onPress === 'function');
const hasAction = (root, id) => !!pressable(root, id);
const textsOf = (root) => root.findAllByType(Text)
  .map((n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children]))
  .flat()
  .filter((c) => typeof c === 'string');

describe('MemoryDetailModal -- sharing a memory', () => {
  let tree;
  const mount = (props) => {
    act(() => {
      tree = renderer.create(
        <MemoryDetailModal memory={memory} place={{ name: 'Amman' }} onClose={jest.fn()} {...props} />,
      );
    });
    return tree.root;
  };
  afterEach(() => { act(() => tree.unmount()); });

  it('does not render the share sheet until the share icon is tapped', () => {
    const root = mount();
    expect(hasAction(root, 'share-link-button')).toBe(false);
  });

  it('tapping the share icon opens the sheet, showing the memory it was opened for', () => {
    const root = mount();
    act(() => pressable(root, 'memory-detail-share-button').props.onPress());

    // The sheet's own real actions are there -- this is ShareMemorySheet, not a stub.
    expect(hasAction(root, 'share-link-button')).toBe(true);
    expect(hasAction(root, 'copy-link-button')).toBe(true);
    expect(hasAction(root, 'then-now-button')).toBe(true);
    // And it shows this memory's own data, not a placeholder.
    expect(textsOf(root)).toContain('A day at the lake');
  });

  it('closing the sheet dismisses it', () => {
    const root = mount();
    act(() => pressable(root, 'memory-detail-share-button').props.onPress());
    expect(hasAction(root, 'share-link-button')).toBe(true);

    act(() => pressable(root, 'share-sheet-close').props.onPress());
    expect(hasAction(root, 'share-link-button')).toBe(false);
  });

  it('the sheet\'s Then & Now action reuses the same onThenNow hand-off as the pill button, not a duplicate', () => {
    const onThenNow = jest.fn();
    // placeMemories with two distinct years so the pill (and so Then & Now) is offered at all.
    const placeMemories = [memory, { ...memory, id: 'm2', entryId: 'm2', year: 2015 }];
    const root = mount({ onThenNow, placeMemories });

    act(() => pressable(root, 'memory-detail-share-button').props.onPress());
    act(() => pressable(root, 'then-now-button').props.onPress());

    expect(onThenNow).toHaveBeenCalledTimes(1);
    expect(onThenNow).toHaveBeenCalledWith(memory);
  });
});
