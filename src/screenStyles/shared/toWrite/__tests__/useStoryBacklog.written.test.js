/**
 * 090 T007 -- the shared list leaves out memories written on this phone (SC-004, US2 scenario 4).
 */
jest.mock('../../../../api/StoryBacklogApi', () => ({ getStoryBacklog: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { getStoryBacklog } from '../../../../api/StoryBacklogApi';
import { storyBacklogSession } from '../../../../services/storyBacklogSession';
import { useStoryBacklog } from '../useStoryBacklog';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mem = (entryId) => ({ entryId, date: '2025-01-01' });
const response = (o = {}) => ({
  count: 3,
  skippedCount: 1,
  latestImportId: 'i',
  places: [
    { placeId: 'p1', memories: [mem('a'), mem('b')] },
    { placeId: 'p2', memories: [mem('c')] },
  ],
  skipped: [mem('s1'), mem('s2')],
  ...o,
});

function mount() {
  const ref = { current: undefined };
  function Probe() { ref.current = useStoryBacklog(); return null; }
  let root;
  act(() => { root = renderer.create(<Probe />); });
  return { ref, unmount: () => act(() => root.unmount()) };
}
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  storyBacklogSession.reset();
  getStoryBacklog.mockReset();
});
afterAll(() => storyBacklogSession.reset());

describe('useStoryBacklog -- written on this phone', () => {
  it('leaves a written memory out of places, and takes one off the count', async () => {
    storyBacklogSession.markWritten('a');
    getStoryBacklog.mockResolvedValue(response());
    const { ref } = mount();
    await flush();
    expect(ref.current.data.places[0].memories.map((m) => m.entryId)).toEqual(['b']);
    expect(ref.current.count).toBe(2);
  });

  it('drops a place left with no memories', async () => {
    storyBacklogSession.markWritten('c');
    getStoryBacklog.mockResolvedValue(response());
    const { ref } = mount();
    await flush();
    expect(ref.current.data.places.map((p) => p.placeId)).toEqual(['p1']);
    expect(ref.current.count).toBe(2);
  });

  it('leaves a written id out of skipped', async () => {
    storyBacklogSession.markWritten('s1');
    getStoryBacklog.mockResolvedValue(response());
    const { ref } = mount();
    await flush();
    expect(ref.current.data.skipped.map((m) => m.entryId)).toEqual(['s2']);
    expect(ref.current.count).toBe(3);
  });

  it('never subtracts twice once the server no longer lists it', async () => {
    storyBacklogSession.markWritten('a');
    getStoryBacklog.mockResolvedValue(response({
      count: 2,
      places: [{ placeId: 'p1', memories: [mem('b')] }, { placeId: 'p2', memories: [mem('c')] }],
    }));
    const { ref } = mount();
    await flush();
    expect(ref.current.count).toBe(2);
    expect(ref.current.data.places).toHaveLength(2);
  });

  it('gives null, not 0, when everything left is written', async () => {
    ['a', 'b', 'c'].forEach((id) => storyBacklogSession.markWritten(id));
    getStoryBacklog.mockResolvedValue(response());
    const { ref } = mount();
    await flush();
    expect(ref.current.count).toBeNull();
  });

  it('keeps the count null while unknown, and applies a write marked after the read on the next render', async () => {
    getStoryBacklog.mockResolvedValue(response());
    const { ref } = mount();
    expect(ref.current.count).toBeNull();
    await flush();
    expect(ref.current.count).toBe(3);
    storyBacklogSession.markWritten('a');
    await act(async () => { await ref.current.reload(); });
    expect(ref.current.count).toBe(2);
  });
});

describe('useStoryBacklog -- the same list object between reads (090 final review)', () => {
  function mountWithRerender() {
    const ref = { current: undefined };
    function Probe() { ref.current = useStoryBacklog(); return null; }
    let root;
    act(() => { root = renderer.create(<Probe tick={0} />); });
    const rerender = (tick) => act(() => { root.update(<Probe tick={tick} />); });
    return { ref, rerender };
  }

  it('gives the same data object on a re-render with no new read, while a written memory is listed', async () => {
    storyBacklogSession.markWritten('a');
    getStoryBacklog.mockResolvedValue(response());
    const { ref, rerender } = mountWithRerender();
    await flush();
    const first = ref.current.data;
    rerender(1);
    expect(ref.current.data).toBe(first);
    expect(ref.current.data.places[0].memories.map((m) => m.entryId)).toEqual(['b']);
  });

  it('still leaves out a memory written after the read, on the next render', async () => {
    getStoryBacklog.mockResolvedValue(response());
    const { ref, rerender } = mountWithRerender();
    await flush();
    expect(ref.current.count).toBe(3);
    storyBacklogSession.markWritten('b');
    rerender(1);
    expect(ref.current.data.places[0].memories.map((m) => m.entryId)).toEqual(['a']);
    expect(ref.current.count).toBe(2);
  });
});
