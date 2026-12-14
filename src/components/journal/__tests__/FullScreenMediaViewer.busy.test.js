/**
 * 049 T015 fix 1 (FR-007): a video playing in the full-screen viewer holds the busy registry, so
 * the 20-hour link refresh never remounts the screens -- and cuts the video off -- while it plays.
 * `expo`'s `useEvent` is stood in for so a case can say whether the player is playing.
 */
let mockPlaying = false;
jest.mock('expo', () => ({ useEvent: () => ({ isPlaying: mockPlaying }) }));
jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { FullScreenMediaViewer } from '../FullScreenMediaViewer';
import { reasons, resetForTests } from '../../../services/busyRegistry';

global.IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => { jest.useFakeTimers(); resetForTests(); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

const video = { id: 'v1', serverUrl: 'https://cdn/v1.mp4', kind: 'video' };
const render = () => {
  let tree;
  act(() => {
    tree = renderer.create(
      <FullScreenMediaViewer visible media={[video]} mediaType="video" onClose={() => {}} />,
    );
  });
  return tree;
};

it('holds the registry while a video plays, and releases it on close', () => {
  mockPlaying = true;
  const tree = render();
  expect(reasons()).toEqual(['playing']);
  act(() => { tree.unmount(); });
  expect(reasons()).toEqual([]);
});

it('holds nothing while the video is paused', () => {
  mockPlaying = false;
  const tree = render();
  expect(reasons()).toEqual([]);
  act(() => { tree.unmount(); });
});
