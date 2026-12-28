/**
 * 086 T017 -- `useStoryBacklog(navigation)`: the one To write list read, shared by the New phone
 * Home and Journal (FR-028..FR-030). Reads on mount and on every later focus, starts the writing session
 * on every good read, a failed first read is an error, a failed re-read keeps the list.
 */
jest.mock('../../../../api/StoryBacklogApi', () => ({ getStoryBacklog: jest.fn() }));
jest.mock('../../../../services/storyBacklogSession', () => ({
  storyBacklogSession: { start: jest.fn() },
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { getStoryBacklog } from '../../../../api/StoryBacklogApi';
import { storyBacklogSession } from '../../../../services/storyBacklogSession';
import { useStoryBacklog, REFRESH_FAILED } from '../useStoryBacklog';

global.IS_REACT_ACT_ENVIRONMENT = true;

const response = (o = {}) => ({ count: 3, skippedCount: 0, latestImportId: 'i', places: [], skipped: [], ...o });

function mount(navigation) {
  const ref = { current: undefined };
  function Probe() { ref.current = useStoryBacklog(navigation); return null; }
  let root;
  act(() => { root = renderer.create(<Probe />); });
  return { ref, unmount: () => act(() => root.unmount()) };
}

function makeNav() {
  const listeners = {};
  return {
    addListener: jest.fn((evt, fn) => { listeners[evt] = fn; return () => { delete listeners[evt]; }; }),
    focus: () => act(async () => { listeners.focus(); await Promise.resolve(); await Promise.resolve(); }),
    listeners,
  };
}

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  getStoryBacklog.mockReset();
  storyBacklogSession.start.mockReset();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => console.warn.mockRestore());

describe('useStoryBacklog', () => {
  it('is loading with a null count until the first read settles', () => {
    getStoryBacklog.mockReturnValue(new Promise(() => {}));
    const { ref } = mount(makeNav());
    expect(ref.current.status).toBe('loading');
    expect(ref.current.count).toBeNull();
    expect(ref.current.data).toBeNull();
  });

  it('reads on mount, is ready with the data and count, and starts the writing session', async () => {
    const data = response({ count: 4 });
    getStoryBacklog.mockResolvedValue(data);
    const { ref } = mount(makeNav());
    await flush();
    expect(ref.current.status).toBe('ready');
    expect(ref.current.data).toBe(data);
    expect(ref.current.count).toBe(4);
    expect(ref.current.notice).toBeNull();
    expect(storyBacklogSession.start).toHaveBeenCalledWith(data);
  });

  it('count is null when nothing waits (same as the Journal badge), never 0', async () => {
    getStoryBacklog.mockResolvedValue(response({ count: 0 }));
    const { ref } = mount(makeNav());
    await flush();
    expect(ref.current.status).toBe('ready');
    expect(ref.current.count).toBeNull();
  });

  it('re-reads on every focus and restarts the session each time', async () => {
    const nav = makeNav();
    getStoryBacklog.mockResolvedValueOnce(response({ count: 4 })).mockResolvedValueOnce(response({ count: 2 }));
    const { ref } = mount(nav);
    await flush();
    await nav.focus(); // the screen arriving: no second read
    await nav.focus();
    expect(getStoryBacklog).toHaveBeenCalledTimes(2);
    expect(ref.current.count).toBe(2);
    expect(storyBacklogSession.start).toHaveBeenCalledTimes(2);
  });

  it('reads once on mount: the first focus (the screen arriving) does not read again', async () => {
    const nav = makeNav();
    getStoryBacklog.mockResolvedValue(response());
    mount(nav);
    await flush();
    await nav.focus();
    expect(getStoryBacklog).toHaveBeenCalledTimes(1);
  });

  it('stops listening on unmount', async () => {
    const nav = makeNav();
    getStoryBacklog.mockResolvedValue(response());
    const { unmount } = mount(nav);
    await flush();
    unmount();
    expect(nav.listeners.focus).toBeUndefined();
  });

  it('a failed first read is an error with no count, and retry reads again', async () => {
    getStoryBacklog.mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce(response({ count: 5 }));
    const { ref } = mount(makeNav());
    await flush();
    expect(ref.current.status).toBe('error');
    expect(ref.current.count).toBeNull();
    expect(storyBacklogSession.start).not.toHaveBeenCalled();
    await act(async () => { ref.current.retry(); await Promise.resolve(); await Promise.resolve(); });
    expect(ref.current.status).toBe('ready');
    expect(ref.current.count).toBe(5);
  });

  it('a failed re-read keeps the list and exposes today\'s notice', async () => {
    const nav = makeNav();
    const data = response({ count: 4 });
    getStoryBacklog.mockResolvedValueOnce(data).mockRejectedValueOnce(new Error('503'));
    const { ref } = mount(nav);
    await flush();
    await nav.focus(); // the screen arriving: no second read
    await nav.focus();
    expect(ref.current.status).toBe('ready');
    expect(ref.current.data).toBe(data);
    expect(ref.current.count).toBe(4);
    expect(ref.current.notice).toBe(REFRESH_FAILED);
    expect(REFRESH_FAILED).toBe('Couldn’t refresh the list. What you see may be out of date.');
  });

  it('the notice clears on the next good read', async () => {
    const nav = makeNav();
    getStoryBacklog.mockResolvedValueOnce(response()).mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(response({ count: 1 }));
    const { ref } = mount(nav);
    await flush();
    await nav.focus(); // the screen arriving: no second read
    await nav.focus();
    await act(async () => { ref.current.reload(); await Promise.resolve(); await Promise.resolve(); });
    expect(ref.current.notice).toBeNull();
    expect(ref.current.count).toBe(1);
  });

  it('works without a navigation object (reads once on mount)', async () => {
    getStoryBacklog.mockResolvedValue(response());
    const { ref } = mount(undefined);
    await flush();
    expect(ref.current.status).toBe('ready');
  });
});
