/**
 * 062 T020 -- a video tile follows its playable copy (FR-008, FR-009, SC-004, US1 1 and 3):
 * unknown / preparing offer no play; absent and ready play; failed says so and the owner can
 * try again. The hook is stood in for; its own behaviour is tested in useVideoPlayback.test.js.
 */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('expo-video-thumbnails', () => ({ getThumbnailAsync: jest.fn(async () => ({ uri: 'file:///generated.jpg' })) }));
jest.mock('../../../hooks/useVideoPlayback', () => ({ useVideoPlayback: jest.fn() }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));

import { useVideoPlayback } from '../../../hooks/useVideoPlayback';
import { VideoThumbnail as NativeThumb } from '../VideoThumbnail';
import { VideoThumbnail as WebThumb } from '../VideoThumbnail.web';

global.IS_REACT_ACT_ENVIRONMENT = true;

const VIDEO = { id: 'v1', kind: 'video', thumbnailUrl: 'https://cdn/v1/grid.webp', url: 'https://cdn/v1/original.mp4' };
const playback = (over = {}) => ({
  state: 'absent', url: null, failureReason: null, isOwner: false,
  tryAgain: jest.fn(), retrying: false, retryError: false, ...over,
});

const render = (Comp, props) => {
  let tree;
  act(() => {
    tree = renderer.create(<Comp width={200} height={120} {...props} />);
  });
  return tree;
};
const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const tile = (tree) => tree.root.findAll((n) => n.props.testID === 'video-play-overlay' && typeof n.props.onPress === 'function')[0];
const playIcons = (tree) => tree.root.findAll((n) => n.props.name === 'play');

describe.each([
  ['native', NativeThumb],
  ['web', WebThumb],
])('VideoThumbnail playback (%s)', (_name, Thumb) => {
  beforeEach(() => useVideoPlayback.mockReset());

  it('watches the video by its id', () => {
    useVideoPlayback.mockReturnValue(playback());
    render(Thumb, { media: VIDEO, onPress: jest.fn() });
    expect(useVideoPlayback).toHaveBeenCalledWith('v1', { enabled: true });
  });

  it('absent: plays the original as before (FR-013)', () => {
    useVideoPlayback.mockReturnValue(playback());
    const onPress = jest.fn();
    const tree = render(Thumb, { media: VIDEO, onPress });
    expect(playIcons(tree).length).toBeGreaterThan(0);
    act(() => tile(tree).props.onPress());
    expect(onPress.mock.calls[0][0].videoUri).toBe(VIDEO.url);
  });

  it('unknown: the poster only, no play, no words (SC-004)', () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'unknown' }));
    const onPress = jest.fn();
    const tree = render(Thumb, { media: VIDEO, onPress });
    expect(tile(tree).props.disabled).toBe(true);
    expect(playIcons(tree)).toHaveLength(0);
    expect(texts(tree).join(' ')).not.toMatch(/prepared/i);
  });

  it('preparing: the poster with "still being prepared", and no play (US1 1)', () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'preparing' }));
    const tree = render(Thumb, { media: VIDEO, onPress: jest.fn() });
    expect(texts(tree)).toContain('Video is still being prepared');
    expect(tile(tree).props.disabled).toBe(true);
    expect(playIcons(tree)).toHaveLength(0);
  });

  it('preparing on a small tile: a compact indicator and the label, not a bare poster (FR-008)', () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'preparing' }));
    const tree = render(Thumb, { media: VIDEO, onPress: jest.fn(), width: 40, height: 40 });
    expect(tree.root.findAll((n) => n.props.name === 'time-outline').length).toBeGreaterThan(0);
    expect(tile(tree).props.accessibilityLabel).toBe('Video is still being prepared');
    expect(tile(tree).props.disabled).toBe(true);
  });

  it('preparing with no poster yet still says so', () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'preparing' }));
    const tree = render(Thumb, { media: { id: 'v1', kind: 'video', url: VIDEO.url }, onPress: jest.fn() });
    expect(texts(tree)).toContain('Video is still being prepared');
  });

  it('ready: plays the playable copy', () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'ready', url: 'https://cdn/v1/play.mp4' }));
    const onPress = jest.fn();
    const tree = render(Thumb, { media: VIDEO, onPress });
    expect(playIcons(tree).length).toBeGreaterThan(0);
    act(() => tile(tree).props.onPress());
    expect(onPress.mock.calls[0][0].videoUri).toBe('https://cdn/v1/play.mp4');
  });

  it('failed, owner: says so with the reason, Try again and the original (US1 3)', () => {
    const tryAgain = jest.fn();
    useVideoPlayback.mockReturnValue(
      playback({ state: 'failed', failureReason: 'corrupt', isOwner: true, tryAgain }),
    );
    const tree = render(Thumb, { media: VIDEO, onPress: jest.fn() });
    const all = texts(tree);
    expect(all).toContain("This video couldn't be prepared");
    expect(all).toContain('file damaged');
    expect(all).toContain('Try again');
    expect(all).toContain('Download original');
    const retry = tree.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function' && n.props.disabled !== undefined && n.findAllByType(Text).some((t) => t.props.children === 'Try again'))[0];
    act(() => retry.props.onPress());
    expect(tryAgain).toHaveBeenCalledTimes(1);
    expect(playIcons(tree)).toHaveLength(0);
  });

  it('failed, owner: Try again is disabled while retrying, and a retry error is shown', () => {
    useVideoPlayback.mockReturnValue(
      playback({ state: 'failed', failureReason: 'corrupt', isOwner: true, retrying: true, retryError: true }),
    );
    const tree = render(Thumb, { media: VIDEO, onPress: jest.fn() });
    expect(texts(tree)).toContain("Couldn't try again just now. Please try later.");
    const retry = tree.root.findAll((n) => n.props.accessibilityRole === 'button' && n.findAllByType(Text).some((t) => t.props.children === 'Try again'))[0];
    expect(retry.props.disabled).toBe(true);
  });

  it('failed, not the owner: says it could not be prepared, offers nothing', () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'failed' }));
    const tree = render(Thumb, { media: VIDEO, onPress: jest.fn() });
    const all = texts(tree);
    expect(all).toContain("This video couldn't be prepared");
    expect(all).not.toContain('Try again');
    expect(all).not.toContain('Download original');
    expect(playIcons(tree)).toHaveLength(0);
  });

  it('a video still on this phone is not watched: it plays from the device', () => {
    useVideoPlayback.mockReturnValue(playback());
    render(Thumb, { media: { ...VIDEO, localPath: 'file:///v1.mov' }, onPress: jest.fn() });
    expect(useVideoPlayback).toHaveBeenCalledWith('v1', { enabled: false });
  });
});

describe('VideoThumbnail playback viewport gating', () => {
  it('a tile in a hidden TileVisibility does not watch the playable copy', () => {
    const { TileVisibility } = require('../../../hooks/mediaVisibility');
    useVideoPlayback.mockReset();
    useVideoPlayback.mockReturnValue(playback());
    act(() => {
      renderer.create(
        <TileVisibility visible={false}>
          <NativeThumb width={200} height={120} media={VIDEO} onPress={jest.fn()} />
        </TileVisibility>,
      );
    });
    expect(useVideoPlayback).toHaveBeenCalledWith('v1', { enabled: false });
  });
});
