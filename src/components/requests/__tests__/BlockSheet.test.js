/** 039 T034 -- the Block bottom sheet: a Block row, then the confirmation (FR-022, FR-023b, FR-023c). */
import React from 'react';
import { Text, TouchableOpacity, Modal } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('../../Avatar', () => () => null);

import BlockSheet from '../BlockSheet';
import { BLOCK_INVITATION_REMINDER } from '../requestsWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

let tree;
const mount = async (props = {}) => {
  const p = { visible: true, name: 'Tarek Nasser', checkInvitation: jest.fn().mockResolvedValue(false), onConfirm: jest.fn(), onClose: jest.fn(), ...props };
  await act(async () => { tree = renderer.create(<BlockSheet {...p} />); });
  await flush();
  return { root: tree.root, p };
};
afterEach(() => { act(() => tree.unmount()); });

it('renders nothing when closed', async () => {
  const { root } = await mount({ visible: false });
  expect(root.findAllByType(Modal)).toHaveLength(0);
});

it('opens on a Block row and Cancel; Cancel and the backdrop and Back only close', async () => {
  const { root, p } = await mount();
  expect(texts(root)).toContain('Block');
  expect(texts(root)).toContain('Cancel');
  expect(p.onConfirm).not.toHaveBeenCalled();
  act(() => byId(root, 'block-sheet-cancel').props.onPress());
  act(() => byId(root, 'block-sheet-backdrop').props.onPress());
  act(() => root.findByType(Modal).props.onRequestClose());
  expect(p.onClose).toHaveBeenCalledTimes(3);
  expect(p.onConfirm).not.toHaveBeenCalled();
});

it('the Block row leads to the 048 confirmation: title, body, no "stays visible" claim, not total', async () => {
  const { root } = await mount();
  act(() => byId(root, 'block-sheet-block').props.onPress());
  await flush();
  const t = texts(root).join(' | ');
  expect(texts(root)).toContain('Block Tarek Nasser?');
  expect(texts(root)).toContain("You won't see each other's memories or comments, and Tarek can't find you or send you requests. Tarek isn't told.");
  expect(t).not.toMatch(/stays visible|already shared/i);
  expect(t).not.toMatch(/completely|everything|\btotal(ly)?\b/i);
  expect(t).not.toContain(BLOCK_INVITATION_REMINDER);
});

it('with an unopened invitation the confirmation adds the Sent by you reminder', async () => {
  const { root, p } = await mount({ checkInvitation: jest.fn().mockResolvedValue(true) });
  act(() => byId(root, 'block-sheet-block').props.onPress());
  await flush();
  expect(texts(root)).toContain('Did you send them an invitation? Withdraw it in Sent by you.');
  expect(p.checkInvitation).toHaveBeenCalledTimes(1);
});

it('Block in the confirmation calls onConfirm once; nothing is blocked before it', async () => {
  const { root, p } = await mount();
  act(() => byId(root, 'block-sheet-block').props.onPress());
  await flush();
  expect(p.onConfirm).not.toHaveBeenCalled();
  act(() => byId(root, 'block-sheet-confirm').props.onPress());
  expect(p.onConfirm).toHaveBeenCalledTimes(1);
});

it('startAt confirm opens straight at the confirmation (the person menu already chose Block)', async () => {
  const { root } = await mount({ startAt: 'confirm' });
  expect(root.findAllByProps({ testID: 'block-sheet-confirm' }).length).toBeGreaterThan(0);
});

it('a busy sheet cannot confirm; a failure is said', async () => {
  const { root, p } = await mount({ startAt: 'confirm', busy: true, failed: true });
  act(() => byId(root, 'block-sheet-confirm').props.onPress());
  expect(p.onConfirm).not.toHaveBeenCalled();
  expect(texts(root).join(' ')).toMatch(/Couldn't block/);
});

it('the confirmation is held until the invitation check has answered', async () => {
  let resolve;
  const checkInvitation = jest.fn(() => new Promise((r) => { resolve = r; }));
  const { root, p } = await mount({ startAt: 'confirm', checkInvitation });
  act(() => byId(root, 'block-sheet-confirm').props.onPress());
  expect(p.onConfirm).not.toHaveBeenCalled();
  await act(async () => { resolve(true); });
  expect(texts(root)).toContain(BLOCK_INVITATION_REMINDER);
  act(() => byId(root, 'block-sheet-confirm').props.onPress());
  expect(p.onConfirm).toHaveBeenCalledTimes(1);
});
