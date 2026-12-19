/**
 * 068 T025 -- RED tests for `useStoryBacklogCount` (T026 builds the hook itself).
 *
 * FR-010 / US2.1: the Journal header icon shows a red number of memories still waiting for a
 * story, and no number when there are none. The count is the server's own
 * `getStoryBacklog().count` (contracts/api.md, same number as the web board's Import count,
 * research.md R7) -- read on mount, gated on being signed in, same shape as `useFavourites`'s
 * `accessToken`/`signedIn` dependency on `useAuth()`.
 *
 * Contract under test, matching this codebase's own convention for a "red number" hook
 * (`useWaitingCount`, 039/053): the hook returns the number directly, and returns `null` --
 * never `0` -- both when there is nothing waiting and when the count is not known (loading,
 * signed out, or a failed read). A consumer such as `NotificationBadge` can then show nothing
 * for `null` without a separate "is this the real zero or just not-loaded-yet" check.
 *
 * It must NOT read `STORY_CARD_LATER_KEY` (or anything else from `AsyncStorage`) -- that flag
 * only hides the Home card for one import (`StoryCard.js`); it has no bearing on how many
 * memories are actually waiting, which is what this hook reports.
 */
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
  },
}));

let mockToken = 'tok';
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ accessToken: mockToken }),
}));

jest.mock('../../api/StoryBacklogApi', () => ({ getStoryBacklog: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getStoryBacklog } from '../../api/StoryBacklogApi';
import { useStoryBacklogCount } from '../useStoryBacklogCount';

global.IS_REACT_ACT_ENVIRONMENT = true;

const backlogResponse = (o = {}) => ({
  count: 6,
  skippedCount: 0,
  latestImportId: 'imp-1',
  next: null,
  places: [],
  skipped: [],
  ...o,
});

function mount() {
  const ref = { current: undefined };
  function Probe() {
    ref.current = useStoryBacklogCount();
    return null;
  }
  let root;
  act(() => { root = renderer.create(<Probe />); });
  return { ref, unmount: () => act(() => root.unmount()) };
}

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  mockToken = 'tok';
  getStoryBacklog.mockReset();
  AsyncStorage.getItem.mockClear();
});

describe('useStoryBacklogCount', () => {
  it('shows no number before the read settles', () => {
    getStoryBacklog.mockReturnValue(new Promise(() => {})); // never resolves in this test
    const { ref } = mount();
    expect(ref.current).toBeNull();
  });

  it('reads the count from the server', async () => {
    getStoryBacklog.mockResolvedValue(backlogResponse({ count: 4 }));
    const { ref } = mount();
    await flush();
    expect(getStoryBacklog).toHaveBeenCalledWith();
    expect(ref.current).toBe(4);
  });

  it('shows no number when the count is 0, never the number 0 itself', async () => {
    getStoryBacklog.mockResolvedValue(backlogResponse({ count: 0 }));
    const { ref } = mount();
    await flush();
    expect(ref.current).toBeNull();
  });

  it('a failed read shows no number, never a stale or wrong one', async () => {
    getStoryBacklog.mockRejectedValue(new Error('503'));
    const { ref } = mount();
    await flush();
    expect(ref.current).toBeNull();
  });

  it('does nothing while signed out, and shows no number', async () => {
    mockToken = null;
    const { ref } = mount();
    await flush();
    expect(getStoryBacklog).not.toHaveBeenCalled();
    expect(ref.current).toBeNull();
  });

  it('never reads AsyncStorage at all -- it does not follow the Home card\'s "Later" flag', async () => {
    getStoryBacklog.mockResolvedValue(backlogResponse({ count: 3, latestImportId: 'imp-1' }));
    const { ref } = mount();
    await flush();
    expect(ref.current).toBe(3);
    expect(AsyncStorage.getItem).not.toHaveBeenCalled();
  });

  it('reads again if remounted with a token that was not there before', async () => {
    mockToken = null;
    const { ref, unmount } = mount();
    await flush();
    expect(ref.current).toBeNull();
    unmount();

    mockToken = 'tok';
    getStoryBacklog.mockResolvedValue(backlogResponse({ count: 2 }));
    const second = mount();
    await flush();
    expect(getStoryBacklog).toHaveBeenCalledTimes(1);
    expect(second.ref.current).toBe(2);
  });
});
