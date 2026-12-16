/** 049 T016 (FR-007): the full-screen viewer plays a fresh address for the owner's own video. */
const mockUseVideoPlayer = jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() }));
jest.mock('expo-video', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { VideoView: (p) => R.createElement(View, p), useVideoPlayer: (...a) => mockUseVideoPlayer(...a) };
});
jest.mock('expo', () => ({ useEvent: () => ({ isPlaying: false }) }));
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { getMedia: jest.fn() } }));
// 062: the playable copy is absent here, so the original (fresh or stored) plays as before.
jest.mock('../../../hooks/useVideoPlayback', () => ({
  useVideoPlayback: () => ({ state: 'absent', url: null, failureReason: null, isOwner: false, tryAgain: () => {}, retrying: false, retryError: false }),
}));
jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { MediaApi } from '../../../api/MediaApi';
import { FullScreenMediaViewer } from '../FullScreenMediaViewer';

global.IS_REACT_ACT_ENVIRONMENT = true;

const video = { id: 'v1', serverUrl: 'https://cdn/old.mp4', kind: 'video' };
const render = async (props) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<FullScreenMediaViewer visible media={[video]} mediaType="video" onClose={() => {}} {...props} />);
  });
  return tree;
};
const sources = () => mockUseVideoPlayer.mock.calls.map((c) => c[0]?.uri).filter(Boolean);

beforeEach(() => { MediaApi.getMedia.mockReset(); mockUseVideoPlayer.mockClear(); });

it('plays the fresh address for her own video, never the stored one first', async () => {
  MediaApi.getMedia.mockResolvedValue({ url: 'https://cdn/new.mp4' });
  const tree = await render({ isOwn: true });
  expect(MediaApi.getMedia).toHaveBeenCalledWith('v1');
  expect(sources()).toEqual(expect.arrayContaining(['https://cdn/new.mp4']));
  expect(sources()).not.toContain('https://cdn/old.mp4');
  act(() => tree.unmount());
});

it('falls back to the stored address when the ask fails', async () => {
  MediaApi.getMedia.mockRejectedValue(new Error('offline'));
  const tree = await render({ isOwn: true });
  expect(sources()).toContain('https://cdn/old.mp4');
  act(() => tree.unmount());
});

it('keeps the stored address, without asking, for someone else\'s video', async () => {
  const tree = await render({});
  expect(MediaApi.getMedia).not.toHaveBeenCalled();
  expect(sources()).toContain('https://cdn/old.mp4');
  act(() => tree.unmount());
});
