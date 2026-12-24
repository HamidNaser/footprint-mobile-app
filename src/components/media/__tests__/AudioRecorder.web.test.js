/**
 * @jest-environment jsdom
 */
// Feature 076 T029 (FR-009): the old recorder panel, in a phone browser, speaks the shared wording
// and offers a way out; it never fails silently.
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('../../../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'microphone', available: false, message: 'No mic here. Type instead.' })),
  recorderPanelMessage: () => "Recording a voice note isn't available. You can type your memory instead.",
}));
const { checkAbility } = require('../../../web/abilities');
const { AudioRecorder } = require('../AudioRecorder.web');

const leaves = (n) =>
  n == null ? [] : typeof n === 'string' ? [n] : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children);
const texts = (r) => leaves(r.toJSON()).join(' | ');

// Every tree is unmounted after its test. A tree left mounted keeps working after the file ends:
// the icon font finishes loading and re-renders it once the test environment is gone, and the
// error that throws lands in whichever file this worker runs next ("window.dispatchEvent is not
// a function"), failing an unrelated suite at random in a full run.
const mounted = [];
const createTracked = (...args) => {
  const tree = TestRenderer.create(...args);
  mounted.push(tree);
  return tree;
};
afterEach(() => {
  mounted.splice(0).forEach((tree) => act(() => tree.unmount()));
});

it('shows the shared microphone message when the browser has no microphone', () => {
  let r;
  act(() => { r = createTracked(<AudioRecorder onCancel={jest.fn()} />); });
  expect(texts(r)).toContain('No mic here. Type instead.');
  expect(texts(r)).not.toMatch(/only available on iOS and Android/);
});

it('still gives plain words, and Cancel, when the browser says the microphone is fine', () => {
  checkAbility.mockReturnValueOnce({ ability: 'microphone', available: true, message: '' });
  const onCancel = jest.fn();
  let r;
  act(() => { r = createTracked(<AudioRecorder onCancel={onCancel} />); });
  expect(texts(r)).toMatch(/type your memory instead/i);
  act(() => { r.root.findAll((n) => typeof n.props.onPress === 'function')[0].props.onPress(); });
  expect(onCancel).toHaveBeenCalled();
});
