/**
 * 126 T008 -- `EveryoneActionsSheet`: the bottom-sheet shell behind Everyone's dots (FR-015, FR-017).
 */
import React from 'react';
import { Text, Modal, Platform, ScrollView, KeyboardAvoidingView, StyleSheet } from 'react-native';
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

  // 126 final review fix 6: a long name wraps in the title, never cut.
  it('the title has no line limit and can shrink beside the circle, so a long name wraps', async () => {
    const name = 'Mahmoud Abdel-Rahman Ali Awad Al-Khatib';
    const tree = await render({ name, onClose: jest.fn() });
    const title = tree.root.findAllByType(Text).find((t) => t.props.children === name);
    expect(title.props.numberOfLines).toBeUndefined();
    const style = StyleSheet.flatten(title.props.style);
    expect(style).toMatchObject({ flexShrink: 1, minWidth: 0 });
  });

  // 126 final review fix 9: on a short screen the sheet stops at 85% and its list scrolls.
  it('the sheet is at most 85% of the screen and its list shrinks to scroll', async () => {
    const tree = await render({ onClose: jest.fn() });
    const sheet = tree.root.findAll((n) => n.props.testID === 'everyone-actions-sheet' && typeof n.type === 'string')[0];
    expect(StyleSheet.flatten(sheet.props.style)).toMatchObject({ maxHeight: '85%' });
    expect(StyleSheet.flatten(tree.root.findByType(ScrollView).props.style)).toMatchObject({ flexShrink: 1 });
  });
});
