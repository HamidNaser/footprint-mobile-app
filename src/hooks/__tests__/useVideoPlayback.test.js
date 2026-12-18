/** 062 T019 -- where a video stands on its playable copy (FR-008, FR-009, FR-013, SC-004). */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));

import { mediaStatusPoller } from '../../services/mediaStatusPoller';
import { MediaApi } from '../../api/MediaApi';
import { useVideoPlayback, clearPlaybackCache, UNKNOWN_FALLBACK_MS } from '../useVideoPlayback';

global.IS_REACT_ACT_ENVIRONMENT = true;

const base = { id: 'v1', status: 'ready', updatedAt: 't1', gridUrl: 'g', displayUrl: 'd' };
const deliver = (payload) => {
  const cb = mediaStatusPoller.watch.mock.calls.at(-1)[1];
  act(() => cb(payload));
};

function setup(id = 'v1', options) {
  const out = { current: null, states: [] };
  function Probe({ mediaId }) {
    out.current = useVideoPlayback(mediaId, options);
    out.states.push(out.current.state);
    return null;
  }
  let tree;
  act(() => {
    tree = renderer.create(<Probe mediaId={id} />);
  });
  return { out, rerender: (next) => act(() => tree.update(<Probe mediaId={next} />)), unmount: () => act(() => tree.unmount()) };
}

describe('useVideoPlayback', () => {
  beforeEach(() => {
    clearPlaybackCache();
    mediaStatusPoller.watch.mockClear();
    mediaStatusPoller.unwatch.mockClear();
    MediaApi.retry.mockReset();
  });

  it('watches the id as a playback watcher and starts unknown (nothing offered before the first answer)', () => {
    const { out } = setup();
    expect(mediaStatusPoller.watch).toHaveBeenCalledWith('v1', expect.any(Function), { playback: true });
    expect(out.current.state).toBe('unknown');
    expect(out.current.url).toBeNull();
  });

  it('the first answer resolves unknown: an older video becomes absent (FR-013), never preparing', () => {
    const { out } = setup();
    deliver(base);
    expect(out.current.state).toBe('absent');
    expect(out.states).not.toContain('preparing');
  });

  it('is not stuck unknown when no answer ever comes: falls back to absent, and a late answer still wins', () => {
    jest.useFakeTimers();
    try {
      const { out } = setup();
      expect(out.current.state).toBe('unknown');
      act(() => {
        jest.advanceTimersByTime(UNKNOWN_FALLBACK_MS + 1);
      });
      expect(out.current.state).toBe('absent');
      deliver({ ...base, playback: { status: 'preparing' } });
      expect(out.current.state).toBe('preparing');
    } finally {
      jest.useRealTimers();
    }
  });

  it('an unavailable answer resolves unknown to absent', () => {
    const { out } = setup();
    deliver({ id: 'v1', status: 'unavailable' });
    expect(out.current.state).toBe('absent');
  });

  it('without an id or when disabled the state is absent and nothing is watched', () => {
    expect(setup(null).out.current.state).toBe('absent');
    expect(setup('v1', { enabled: false }).out.current.state).toBe('absent');
    expect(mediaStatusPoller.watch).not.toHaveBeenCalled();
  });

  it('a disabled hook ignores the cached answer (a video on the phone plays from the phone)', () => {
    const first = setup('v1');
    deliver({ ...base, playback: { status: 'preparing' } });
    first.unmount();
    expect(setup('v1', { enabled: true }).out.current.state).toBe('preparing'); // off-screen tiles keep the cache
    expect(setup('v1', { enabled: false }).out.current.state).toBe('absent');
  });

  it('goes preparing, then ready with the url', () => {
    const { out } = setup();
    deliver({ ...base, playback: { status: 'preparing' } });
    expect(out.current.state).toBe('preparing');
    expect(out.current.url).toBeNull();
    deliver({ ...base, playback: { status: 'ready', url: 'https://cdn/v1/play.mp4' } });
    expect(out.current.state).toBe('ready');
    expect(out.current.url).toBe('https://cdn/v1/play.mp4');
  });

  it('reports failed, with the reason only for the owner', () => {
    const { out } = setup();
    deliver({ ...base, playback: { status: 'failed', failureReason: 'corrupt' } });
    expect(out.current.state).toBe('failed');
    expect(out.current.failureReason).toBe('corrupt');
    expect(out.current.isOwner).toBe(true);
    deliver({ ...base, playback: { status: 'failed' } });
    expect(out.current.isOwner).toBe(false);
  });

  it('remembers the last answer so a player opened over a preparing tile does not offer the original', () => {
    const first = setup();
    deliver({ ...base, playback: { status: 'preparing' } });
    first.unmount();
    expect(setup().out.current.state).toBe('preparing');
  });

  it('unwatches on unmount and when the id changes', () => {
    const { rerender, unmount } = setup();
    const cb = mediaStatusPoller.watch.mock.calls[0][1];
    rerender('v2');
    expect(mediaStatusPoller.unwatch).toHaveBeenCalledWith('v1', cb);
    expect(mediaStatusPoller.watch).toHaveBeenLastCalledWith('v2', expect.any(Function), { playback: true });
    unmount();
    expect(mediaStatusPoller.unwatch).toHaveBeenCalledTimes(2);
  });

  it('tryAgain retries then watches again, showing preparing meanwhile', async () => {
    MediaApi.retry.mockResolvedValue({ id: 'v1', status: 'pending' });
    const { out } = setup();
    deliver({ ...base, playback: { status: 'failed', failureReason: 'corrupt' } });
    await act(async () => {
      await out.current.tryAgain();
    });
    expect(MediaApi.retry).toHaveBeenCalledWith('v1');
    expect(out.current.state).toBe('preparing');
    expect(mediaStatusPoller.watch).toHaveBeenCalledTimes(2);
  });

  it('tryAgain treats a 409 as "look again"', async () => {
    MediaApi.retry.mockRejectedValue(Object.assign(new Error('x'), { status: 409 }));
    const { out } = setup();
    deliver({ ...base, playback: { status: 'failed', failureReason: 'corrupt' } });
    await act(async () => {
      await out.current.tryAgain();
    });
    expect(out.current.state).toBe('preparing');
    expect(out.current.retryError).toBe(false);
  });

  it('tryAgain reports an error and stays failed when the retry call fails', async () => {
    MediaApi.retry.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    const { out } = setup();
    deliver({ ...base, playback: { status: 'failed', failureReason: 'corrupt' } });
    await act(async () => {
      await out.current.tryAgain();
    });
    expect(out.current.state).toBe('failed');
    expect(out.current.retryError).toBe(true);
    expect(out.current.retrying).toBe(false);
  });
});
