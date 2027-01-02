/**
 * 126 T008 -- `EveryoneActionsSheet`: the bottom-sheet shell behind Everyone's dots (FR-015, FR-017).
 */
import React from 'react';
import { Text, Modal, Platform, ScrollView, KeyboardAvoidingView } from 'react-native';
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

  // 126 T009 fix 1: the change-word field sits in the sheet, so the sheet keeps it and Ask above the
  // keyboard, as the Family host list does (NewFamilyView) and as SaveAudienceSheet does in its Modal.
  it('keeps taps with the keyboard up and moves the content above it (iOS)', async () => {
    const tree = await render({ onClose: jest.fn() });
    const scroll = tree.root.findByType(ScrollView);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
    const avoid = tree.root.findByType(KeyboardAvoidingView);
    expect(avoid.props.behavior).toBe(Platform.OS === 'ios' ? 'padding' : undefined);
    // The backdrop and the sheet are inside it, so the whole sheet rises.
    expect(avoid.findAll((n) => n.props.testID === 'everyone-actions-sheet').length).toBeGreaterThan(0);
    expect(avoid.findAll((n) => n.props.testID === 'everyone-actions-sheet-backdrop').length).toBeGreaterThan(0);
  });

  it('calls onClose once for Android Back (onRequestClose)', async () => {
    const onClose = jest.fn();
    const tree = await render({ onClose });
    act(() => tree.root.findByType(Modal).props.onRequestClose());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
