// Feature 076 T028: the older camera component says the shared browser message, not its own.
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('../../../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'camera', available: false, message: 'Shared camera message.' })),
}));
const { CameraCapture } = require('../CameraCapture.web');

const leaves = (n) =>
  n == null ? [] : typeof n === 'string' ? [n] : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children);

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

it('shows the shared camera message and a Close button', () => {
  let r;
  act(() => {
    r = createTracked(<CameraCapture onClose={jest.fn()} />);
  });
  const t = leaves(r.toJSON()).join(' ');
  expect(t).toContain('Shared camera message.');
  expect(t).not.toContain('only available on iOS and Android');
  expect(t).toContain('Close');
});
