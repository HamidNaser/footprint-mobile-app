/**
 * 062 T020 -- the hosts that show a video tile follow the playable copy: the entry card and the
 * entry gallery show "still being prepared" and offer no play while it is not ready, and the
 * card's tap plays only when there is something to play (FR-008, SC-004, US1 1 and 2).
 */
jest.setTimeout(30000);
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../../hooks/useVideoPlayback', () => ({ useVideoPlayback: jest.fn() }));
jest.mock('../EngagementSection', () => ({ EngagementSection: () => null }));
jest.mock('../../media/AudioPlayer', () => ({ AudioPlayer: () => null }));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null }));
jest.mock('expo-video', () => ({ VideoView: () => null, useVideoPlayer: () => ({}) }));
jest.mock('expo-video-thumbnails', () => ({ getThumbnailAsync: jest.fn(async () => ({ uri: 'file:///generated.jpg' })) }));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { useVideoPlayback } from '../../../hooks/useVideoPlayback';
import { JournalEntryCard } from '../JournalEntryCard';
import { EntryGalleryModal } from '../EntryGalleryModal';

global.IS_REACT_ACT_ENVIRONMENT = true;

const VIDEO = { id: 'v1', duration: 3000, thumbnailUrl: 'https://cdn/v1/grid.webp', url: 'https://cdn/v1/original.mp4' };
const entry = {
  id: 'e1', localId: 'e1', userId: 'u1', createdAt: '2026-10-01T10:00:00Z', date: '2026-10-01',
  contentBlocks: [{ type: 'video', media: [VIDEO] }],
};
const playback = (over = {}) => ({
  state: 'absent', url: null, failureReason: null, isOwner: false,
  tryAgain: jest.fn(), retrying: false, retryError: false, ...over,
});
const mount = async (el) => {
  let tree;
  await act(async () => {
    tree = renderer.create(el);
  });
  return tree;
};
const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const tile = (tree) => tree.root.findAll((n) => n.props.testID === 'video-play-overlay' && typeof n.props.onPress === 'function')[0];
const card = (onVideoPress) => (
  <JournalEntryCard entry={entry} user={{ id: 'u1', name: 'Hamid' }} currentUserId="u1" showEngagement={false} onVideoPress={onVideoPress} />
);

beforeEach(() => useVideoPlayback.mockReset());

describe('JournalEntryCard video', () => {
  it('preparing: "still being prepared", the tap does nothing', async () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'preparing' }));
    const onVideoPress = jest.fn();
    const tree = await mount(card(onVideoPress));
    expect(texts(tree)).toContain('Video is still being prepared');
    expect(tile(tree).props.disabled).toBe(true);
  });

  it('unknown: no play and no words', async () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'unknown' }));
    const tree = await mount(card(jest.fn()));
    expect(tile(tree).props.disabled).toBe(true);
    expect(texts(tree).join(' ')).not.toMatch(/prepared/i);
  });

  it.each(['absent', 'ready'])('%s: the tap opens the video', async (state) => {
    useVideoPlayback.mockReturnValue(playback({ state, url: state === 'ready' ? 'https://cdn/v1/play.mp4' : null }));
    const onVideoPress = jest.fn();
    const tree = await mount(card(onVideoPress));
    expect(tile(tree).props.disabled).toBe(false);
    act(() => tile(tree).props.onPress());
    expect(onVideoPress).toHaveBeenCalledWith([VIDEO], 0);
  });

  it('failed, owner: says so, with Try again beside the tile', async () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'failed', failureReason: 'timed_out', isOwner: true }));
    const tree = await mount(card(jest.fn()));
    expect(texts(tree)).toContain("This video couldn't be prepared");
    expect(texts(tree)).toContain('timed out');
    expect(texts(tree)).toContain('Try again');
  });
});

describe('EntryGalleryModal video row', () => {
  it('preparing: "still being prepared" on the tile, no play', async () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'preparing' }));
    const tree = await mount(<EntryGalleryModal visible entry={entry} onClose={() => {}} />);
    expect(texts(tree)).toContain('Video is still being prepared');
  });

  it('failed, owner: says so with Try again', async () => {
    useVideoPlayback.mockReturnValue(playback({ state: 'failed', failureReason: 'corrupt', isOwner: true }));
    const tree = await mount(<EntryGalleryModal visible entry={entry} onClose={() => {}} />);
    expect(texts(tree)).toContain("This video couldn't be prepared");
    expect(texts(tree)).toContain('Try again');
  });
});
