/** 048 T025 (FR-005, FR-006, FR-008) -- the Remove sheet: why, the wrong-person second step, the done lines. */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import RemoveSheet from '../RemoveSheet';

global.IS_REACT_ACT_ENVIRONMENT = true;
const byId = (root, id) => root.root.findAll((n) => n.props?.testID === id);
const press = async (root, id) => { await act(async () => { byId(root, id)[0].props.onPress(); }); };
const texts = (root) => root.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));

function open(onRemove = jest.fn().mockResolvedValue(null), onClose = jest.fn()) {
  let root;
  act(() => { root = renderer.create(<RemoveSheet visible name="Samir Nasser" avatar={null} onRemove={onRemove} onClose={onClose} />); });
  return { root, onRemove, onClose };
}

it('asks why: title, question, both choices, Cancel; tells no one', () => {
  const { root } = open();
  const t = texts(root);
  expect(t).toContain('Remove Samir Nasser?');
  expect(t).toContain("Samir isn't told which you pick.");
  expect(t).toContain('I added the wrong person');
  expect(t).toContain('End the connection');
  expect(byId(root, 'remove-sheet-cancel')).not.toHaveLength(0);
});

it('wrong person: nothing is sent until Yes, wrong person; Back returns to the choice', async () => {
  const { root, onRemove } = open();
  await press(root, 'remove-sheet-wrong');
  expect(onRemove).not.toHaveBeenCalled();
  expect(texts(root)).toContain('Are you sure it was the wrong person?');
  await press(root, 'remove-sheet-back');
  expect(texts(root)).toContain('I added the wrong person');
  expect(onRemove).not.toHaveBeenCalled();
  await press(root, 'remove-sheet-wrong');
  await press(root, 'remove-sheet-yes');
  expect(onRemove).toHaveBeenCalledWith('wrong_person');
  expect(texts(root)).toContain("Removed. You won't see each other's memories.");
});

it('End the connection sends reason=ended at once, no second step', async () => {
  const { root, onRemove } = open();
  await press(root, 'remove-sheet-ended');
  expect(onRemove).toHaveBeenCalledWith('ended');
  expect(texts(root)).toContain('Removed. You both keep what was already shared.');
});

it.each(['friend', 'family'])('ended while the %s link remains says so', async (kind) => {
  const { root } = open(jest.fn().mockResolvedValue({ stillConnected: kind }));
  await press(root, 'remove-sheet-ended');
  expect(texts(root)).toContain(`Removed. Samir is still your ${kind}.`);
});

it('Cancel changes nothing', async () => {
  const { root, onRemove, onClose } = open();
  await press(root, 'remove-sheet-cancel');
  expect(onClose).toHaveBeenCalled();
  expect(onRemove).not.toHaveBeenCalled();
});

it('a failed remove shows the usual error, never a Removed line, and stays', async () => {
  const { root } = open(jest.fn().mockRejectedValue(new Error('x')));
  await press(root, 'remove-sheet-ended');
  expect(texts(root)).toContain("Couldn't remove \u2014 try again");
  expect(texts(root).some((s) => s.startsWith('Removed.'))).toBe(false);
  expect(byId(root, 'remove-sheet-ended')).not.toHaveLength(0);
});
