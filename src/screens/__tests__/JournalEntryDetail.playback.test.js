/**
 * 062 T020 (SC-004, FR-008, FR-009): the entry screen's video player does not start on a video
 * whose playable copy is not ready; it says "still being prepared" or that it could not be
 * prepared, and plays the copy (or, for an older video, the original) otherwise.
 */
const mockUseVideoPlayer = jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() }));
jest.mock('expo-video', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    VideoView: (props) => ReactLib.createElement(View, { ...props, testID: 'video-view' }),
    useVideoPlayer: (...a) => mockUseVideoPlayer(...a),
  };
});
jest.mock('expo', () => ({ useEvent: () => ({ isPlaying: false }) }));
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../api/MediaApi', () => ({ MediaApi: { getMedia: jest.fn(), retry: jest.fn() } }));
jest.mock('../../hooks/useVideoPlayback', () => ({ useVideoPlayback: jest.fn() }));

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { useVideoPlayback } from '../../hooks/useVideoPlayback';
import { JournalEntryDetail } from '../JournalEntryDetail';

global.IS_REACT_ACT_ENVIRONMENT = true;

const video = { id: 'v1', kind: 'video', serverUrl: 'https://cdn/orig.mp4', thumbnailUrl: 'https://cdn/v1/grid.webp' };
const entry = {
  localId: 'l1', id: 'l1', userId: 'u1', visibility: 'private', syncStatus: 'synced',
  createdAt: Date.now(), date: '2026-11-10',
  contentBlocks: [{ type: 'video', duration: 5000, media: video }],
};
const playback = (over = {}) => ({
  state: 'absent', url: null, failureReason: null, isOwner: false,
  tryAgain: jest.fn(), retrying: false, retryError: false, ...over,
});
const sources = () => mockUseVideoPlayer.mock.calls.map((c) => c[0]?.uri).filter(Boolean);

// The tile is the first thing that says "prepared"/offers play; the modal opens through the
// host's own touchable around the tile.
const open = async (state) => {
  useVideoPlayback.mockReturnValue(state);
  let tree;
  await act(async () => {
    tree = renderer.create(<JournalEntryDetail entry={entry} user={{ id: 'u1', name: 'Sam' }} onBack={() => {}} />);
  });
  const host = tree.root.findAllByType(TouchableOpacity).find((t) => t.findAll((n) => n.props.testID === 'video-play-overlay').length > 0 && typeof t.props.onPress === 'function' && t.props.testID !== 'video-play-overlay');
  await act(async () => host.props.onPress());
  return tree;
};
const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

beforeEach(() => {
  mockUseVideoPlayer.mockClear();
  useVideoPlayback.mockReset();
});

it('absent: the original plays as today', async () => {
  const tree = await open(playback());
  expect(sources()).toContain('https://cdn/orig.mp4');
  expect(tree.root.findAll((n) => n.props.testID === 'video-view').length).toBeGreaterThan(0);
});

it('ready: the playable copy plays', async () => {
  await open(playback({ state: 'ready', url: 'https://cdn/v1/play.mp4' }));
  expect(sources()).toContain('https://cdn/v1/play.mp4');
  expect(sources()).not.toContain('https://cdn/orig.mp4');
});

it('preparing: no player, "still being prepared"', async () => {
  const tree = await open(playback({ state: 'preparing' }));
  expect(sources()).toEqual([]);
  expect(tree.root.findAll((n) => n.props.testID === 'video-view')).toHaveLength(0);
  expect(texts(tree)).toContain('Video is still being prepared');
  // the tile has its poster, so this plate is the modal's notice
  expect(tree.root.findAll((n) => n.props.testID === 'media-preparing').length).toBeGreaterThan(0);
});

it('failed, owner: says so and offers Try again', async () => {
  const tree = await open(playback({ state: 'failed', failureReason: 'corrupt', isOwner: true }));
  expect(sources()).toEqual([]);
  expect(texts(tree).filter((t) => t === 'Try again').length).toBe(2); // the tile's, and the player's
  expect(texts(tree).filter((t) => t === "This video couldn't be prepared").length).toBe(2);
});
