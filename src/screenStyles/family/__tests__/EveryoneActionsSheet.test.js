/**
 * 126 T008 -- `EveryoneActionsSheet`: the bottom-sheet shell behind Everyone's dots (FR-015, FR-017).
 */
import React from 'react';
import { Text, Modal } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import EveryoneActionsSheet from '../EveryoneActionsSheet';

global.IS_REACT_ACT_ENVIRONMENT = true;

let trees = [];
const render = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <EveryoneActionsSheet visible name="Mona Naser" onClose={props.onClose} {...props}>
        <Text>inside the sheet</Text>
      </EveryoneActionsSheet>,
    );
  });
  trees.push(tree);
  return tree;
};
const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

afterEach(() => {
  trees.forEach((t) => act(() => t.unmount()));
  trees = [];
});

describe('EveryoneActionsSheet', () => {
  it('renders nothing when not visible', async () => {
    const tree = await render({ visible: false, onClose: jest.fn() });
    expect(tree.toJSON()).toBeNull();
  });

  it('shows the name and the children when visible', async () => {
    const tree = await render({ onClose: jest.fn() });
    expect(texts(tree)).toEqual(expect.arrayContaining(['Mona Naser', 'inside the sheet']));
    expect(tree.root.findByProps({ testID: 'everyone-actions-sheet-modal' })).toBeTruthy();
  });

  it('is a transparent sliding modal', async () => {
    const tree = await render({ onClose: jest.fn() });
    const modal = tree.root.findByType(Modal);
    expect(modal.props.transparent).toBe(true);
    expect(modal.props.animationType).toBe('slide');
  });

  it('calls onClose once for a backdrop press', async () => {
    const onClose = jest.fn();
    const tree = await render({ onClose });
    act(() => tree.root.findByProps({ testID: 'everyone-actions-sheet-backdrop' }).props.onPress());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose once for Android Back (onRequestClose)', async () => {
    const onClose = jest.fn();
    const tree = await render({ onClose });
    act(() => tree.root.findByType(Modal).props.onRequestClose());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
