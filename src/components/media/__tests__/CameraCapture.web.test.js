// Feature 076 T028: the older camera component says the shared browser message, not its own.
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('../../../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'camera', available: false, message: 'Shared camera message.' })),
}));
const { CameraCapture } = require('../CameraCapture.web');

const leaves = (n) =>
  n == null ? [] : typeof n === 'string' ? [n] : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children);

it('shows the shared camera message and a Close button', () => {
  let r;
  act(() => {
    r = TestRenderer.create(<CameraCapture onClose={jest.fn()} />);
  });
  const t = leaves(r.toJSON()).join(' ');
  expect(t).toContain('Shared camera message.');
  expect(t).not.toContain('only available on iOS and Android');
  expect(t).toContain('Close');
});
