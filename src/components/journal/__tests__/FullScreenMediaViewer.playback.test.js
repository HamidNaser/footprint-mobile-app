/**
 * 062 T020 -- the full-screen viewer does not start a player that would fail (SC-004): unknown and
 * preparing show the poster (preparing says so), failed says so and the owner can try again,
 * absent plays the original (FR-013), ready plays the playable copy.
 */
const mockUseVideoPlayer = jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() }));
jest.mock('expo-video', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { VideoView: (p) => R.createElement(View, { ...p, testID: 'video-view' }), useVideoPlayer: (...a) => mockUseVideoPlayer(...a) };
});
jest.mock('expo', () => ({ useEvent: () => ({ isPlaying: false }) }));
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { getMedia: jest.fn() } }));
jest.mock('../../../hooks/useVideoPlayback', () => ({ useVideoPlayback: jest.fn() }));
jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});

import React from 'react';
import { Image, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { useVideoPlayback } from '../../../hooks/useVideoPlayback';
import { FullScreenMediaViewer } from '../FullScreenMediaViewer';

global.IS_REACT_ACT_ENVIRONMENT = true;

const video = { id: 'v1', serverUrl: 'https://cdn/orig.mp4', thumbnailUrl: 'https://cdn/v1/grid.webp', kind: 'video' };
const playback = (over = {}) => ({
  state: 'absent', url: null, failureReason: null, isOwner: false,
  tryAgain: jest.fn(), retrying: false, retryError: false, ...over,
});
const render = async ({ media = video, ...props } = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<FullScreenMediaViewer visible media={[media]} mediaType="video" onClose={() => {}} {...props} />);
  });
  return tree;
};
const sources = () => mockUseVideoPlayer.mock.calls.map((c) => c[0]?.uri).filter(Boolean);
const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const views = (tree) => tree.root.findAll((n) => n.props.testID === 'video-view');

beforeEach(() => {
  jest.useFakeTimers();
  mockUseVideoPlayer.mockClear();
  useVideoPlayback.mockReset();
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

it('absent: plays the original as today (FR-013)', async () => {
  useVideoPlayback.mockReturnValue(playback());
  const tree = await render();
  expect(views(tree).length).toBeGreaterThan(0);
  expect(sources()).toContain('https://cdn/orig.mp4');
  expect(useVideoPlayback).toHaveBeenCalledWith('v1', { enabled: true });
});

it('ready: plays the playable copy, never the original', async () => {
  useVideoPlayback.mockReturnValue(playback({ state: 'ready', url: 'https://cdn/v1/play.mp4' }));
  await render();
  expect(sources()).toContain('https://cdn/v1/play.mp4');
  expect(sources()).not.toContain('https://cdn/orig.mp4');
});

it('unknown: the poster only, no player, no play, no words', async () => {
  useVideoPlayback.mockReturnValue(playback({ state: 'unknown' }));
  const tree = await render();
  expect(sources()).toEqual([]);
  expect(views(tree)).toHaveLength(0);
  expect(tree.root.findAllByType(Image).map((i) => i.props.source.uri)).toEqual(['https://cdn/v1/grid.webp']);
  expect(texts(tree).join(' ')).not.toMatch(/prepared/i);
});

it('preparing: the poster with "still being prepared", no player', async () => {
  useVideoPlayback.mockReturnValue(playback({ state: 'preparing' }));
  const tree = await render();
  expect(sources()).toEqual([]);
  expect(views(tree)).toHaveLength(0);
  expect(texts(tree)).toContain('Video is still being prepared');
});

it('failed, owner: says so with the reason; Try again calls the hook; the original is offered', async () => {
  const tryAgain = jest.fn();
  useVideoPlayback.mockReturnValue(playback({ state: 'failed', failureReason: 'unsupported_format', isOwner: true, tryAgain }));
  const tree = await render({ isOwn: true });
  expect(sources()).toEqual([]);
  const all = texts(tree);
  expect(all).toContain("This video couldn't be prepared");
  expect(all).toContain('format not supported');
  expect(all).toContain('Download original');
  const retry = tree.root.findAll((n) => n.props.accessibilityRole === 'button' && n.findAllByType(Text).some((t) => t.props.children === 'Try again'))[0];
  act(() => retry.props.onPress());
  expect(tryAgain).toHaveBeenCalledTimes(1);
});

it('failed, not the owner: says so, offers nothing', async () => {
  useVideoPlayback.mockReturnValue(playback({ state: 'failed' }));
  const tree = await render();
  const all = texts(tree);
  expect(all).toContain("This video couldn't be prepared");
  expect(all).not.toContain('Try again');
});

it('a video on this phone is not watched and plays from the device', async () => {
  useVideoPlayback.mockReturnValue(playback());
  await render({ media: { ...video, localPath: 'file:///v1.mov' } });
  expect(useVideoPlayback).toHaveBeenCalledWith('v1', { enabled: false });
  expect(sources()).toContain('file:///v1.mov');
});
