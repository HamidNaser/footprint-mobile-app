/**
 * 086 T007: hearts and comments on the New Home (research R1, FR-008). Acts on `serverId`, follows
 * the Journal's like/unlike rule, shows a heart at once and rolls it back on failure, raises the
 * comment count once a comment is saved, keeps two quick taps from crossing and leaves read-only
 * memories alone.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../api/ReactionsApi', () => ({
  ReactionsApi: { likeEntry: jest.fn(), unlikeEntry: jest.fn() },
}));
jest.mock('../../../api/CommentsApi', () => ({
  CommentsApi: { addComment: jest.fn() },
}));

const { ReactionsApi } = require('../../../api/ReactionsApi');
const { CommentsApi } = require('../../../api/CommentsApi');
const { useMemoryEngagement } = require('../useMemoryEngagement');

/** A stand-in for `useHomeTimeline`'s list and its `update(serverId, patch|fn)`. */
function makeStore(items) {
  const byId = new Map(items.map((item) => [item.serverId, item]));
  const update = jest.fn((serverId, patch) => {
    const current = byId.get(serverId);
    if (!current) return;
    const change = typeof patch === 'function' ? patch(current) : patch;
    byId.set(serverId, { ...current, ...change });
  });
  return { get: (id) => byId.get(id), update };
}

const memory = (serverId, extra = {}) => ({
  serverId,
  localId: serverId,
  readOnly: false,
  likeSummary: { likes: 2, likedByMe: false },
  responsesCount: 3,
  ...extra,
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let latest;
function Probe({ update }) {
  latest = useMemoryEngagement({ update });
  return null;
}

async function mount(store) {
  await act(async () => {
    renderer.create(<Probe update={store.update} />);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  ReactionsApi.likeEntry.mockResolvedValue({ success: true });
  ReactionsApi.unlikeEntry.mockResolvedValue({ success: true });
});

describe('heart', () => {
  it('likes by serverId when not liked, shown at once', async () => {
    const store = makeStore([memory('a'), memory('b')]);
    await mount(store);
    const call = deferred();
    ReactionsApi.likeEntry.mockReturnValue(call.promise);

    let done;
    act(() => {
      done = latest.heart(store.get('b'), 'heart');
    });
    expect(ReactionsApi.likeEntry).toHaveBeenCalledWith('b');
    expect(ReactionsApi.unlikeEntry).not.toHaveBeenCalled();
    expect(store.get('b').likeSummary).toEqual({ likes: 3, likedByMe: true });
    expect(store.get('a').likeSummary).toEqual({ likes: 2, likedByMe: false });

    await act(async () => {
      call.resolve({ success: true });
      await done;
    });
    expect(store.get('b').likeSummary).toEqual({ likes: 3, likedByMe: true });
  });

  it('unlikes when the heart is tapped on a liked memory', async () => {
    const store = makeStore([memory('a', { likeSummary: { likes: 2, likedByMe: true } })]);
    await mount(store);
    await act(async () => {
      await latest.heart(store.get('a'), 'heart');
    });
    expect(ReactionsApi.unlikeEntry).toHaveBeenCalledWith('a');
    expect(ReactionsApi.likeEntry).not.toHaveBeenCalled();
    expect(store.get('a').likeSummary).toEqual({ likes: 1, likedByMe: false });
  });

  it('unlikes when there is no reaction key', async () => {
    const store = makeStore([memory('a', { likeSummary: { likes: 1, likedByMe: true } })]);
    await mount(store);
    await act(async () => {
      await latest.heart(store.get('a'), null);
    });
    expect(ReactionsApi.unlikeEntry).toHaveBeenCalledWith('a');
    expect(store.get('a').likeSummary).toEqual({ likes: 0, likedByMe: false });
  });

  it('stores any other reaction choice as a like', async () => {
    const store = makeStore([memory('a')]);
    await mount(store);
    await act(async () => {
      await latest.heart(store.get('a'), 'laugh');
    });
    expect(ReactionsApi.likeEntry).toHaveBeenCalledWith('a');
    expect(store.get('a').likeSummary).toEqual({ likes: 3, likedByMe: true });
  });

  it('another reaction on a liked memory is a like and does not count twice', async () => {
    const store = makeStore([memory('a', { likeSummary: { likes: 2, likedByMe: true } })]);
    await mount(store);
    await act(async () => {
      await latest.heart(store.get('a'), 'laugh');
    });
    expect(ReactionsApi.likeEntry).toHaveBeenCalledWith('a');
    expect(store.get('a').likeSummary).toEqual({ likes: 2, likedByMe: true });
  });

  it('rolls the heart back when the like fails, and does not reject', async () => {
    const store = makeStore([memory('a')]);
    await mount(store);
    ReactionsApi.likeEntry.mockRejectedValue(new Error('offline'));
    await act(async () => {
      await expect(latest.heart(store.get('a'), 'heart')).resolves.toBeUndefined();
    });
    expect(store.get('a').likeSummary).toEqual({ likes: 2, likedByMe: false });
  });

  it('rolls the heart back when the unlike fails', async () => {
    const store = makeStore([memory('a', { likeSummary: { likes: 5, likedByMe: true } })]);
    await mount(store);
    ReactionsApi.unlikeEntry.mockRejectedValue(new Error('offline'));
    await act(async () => {
      await latest.heart(store.get('a'), 'heart');
    });
    expect(store.get('a').likeSummary).toEqual({ likes: 5, likedByMe: true });
  });

  it('a memory without a likeSummary starts from zero', async () => {
    const store = makeStore([memory('a', { likeSummary: undefined })]);
    await mount(store);
    await act(async () => {
      await latest.heart(store.get('a'), 'heart');
    });
    expect(store.get('a').likeSummary).toEqual({ likes: 1, likedByMe: true });
  });

  it('two quick taps on the same memory do not cross: the second is ignored while one is in flight', async () => {
    const store = makeStore([memory('a')]);
    await mount(store);
    const call = deferred();
    ReactionsApi.likeEntry.mockReturnValue(call.promise);

    let first;
    act(() => {
      first = latest.heart(store.get('a'), 'heart');
    });
    act(() => {
      latest.heart(store.get('a'), 'heart');
    });
    expect(ReactionsApi.likeEntry).toHaveBeenCalledTimes(1);
    expect(ReactionsApi.unlikeEntry).not.toHaveBeenCalled();
    expect(store.get('a').likeSummary).toEqual({ likes: 3, likedByMe: true });

    await act(async () => {
      call.resolve({ success: true });
      await first;
    });
    expect(store.get('a').likeSummary).toEqual({ likes: 3, likedByMe: true });

    // Once it lands, the next tap acts again (now an unlike).
    await act(async () => {
      await latest.heart(store.get('a'), 'heart');
    });
    expect(ReactionsApi.unlikeEntry).toHaveBeenCalledWith('a');
    expect(store.get('a').likeSummary).toEqual({ likes: 2, likedByMe: false });
  });

  it('a failed tap releases the memory, so the next tap acts', async () => {
    const store = makeStore([memory('a')]);
    await mount(store);
    ReactionsApi.likeEntry.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await latest.heart(store.get('a'), 'heart');
    });
    await act(async () => {
      await latest.heart(store.get('a'), 'heart');
    });
    expect(ReactionsApi.likeEntry).toHaveBeenCalledTimes(2);
    expect(store.get('a').likeSummary).toEqual({ likes: 3, likedByMe: true });
  });

  it('taps on two different memories each go ahead', async () => {
    const store = makeStore([memory('a'), memory('b')]);
    await mount(store);
    const callA = deferred();
    ReactionsApi.likeEntry.mockReturnValueOnce(callA.promise);
    let first;
    act(() => {
      first = latest.heart(store.get('a'), 'heart');
    });
    await act(async () => {
      await latest.heart(store.get('b'), 'heart');
    });
    expect(ReactionsApi.likeEntry).toHaveBeenNthCalledWith(1, 'a');
    expect(ReactionsApi.likeEntry).toHaveBeenNthCalledWith(2, 'b');
    await act(async () => {
      callA.resolve({ success: true });
      await first;
    });
    expect(store.get('a').likeSummary.likedByMe).toBe(true);
    expect(store.get('b').likeSummary.likedByMe).toBe(true);
  });

  it('leaves a read-only memory alone', async () => {
    const store = makeStore([memory('a', { readOnly: true })]);
    await mount(store);
    await act(async () => {
      await latest.heart(store.get('a'), 'heart');
    });
    expect(ReactionsApi.likeEntry).not.toHaveBeenCalled();
    expect(ReactionsApi.unlikeEntry).not.toHaveBeenCalled();
    expect(store.update).not.toHaveBeenCalled();
  });

  it('leaves a memory with no server id alone', async () => {
    const store = makeStore([]);
    await mount(store);
    await act(async () => {
      await latest.heart({ localId: 'local_1', likeSummary: { likes: 0, likedByMe: false } }, 'heart');
    });
    expect(ReactionsApi.likeEntry).not.toHaveBeenCalled();
    expect(store.update).not.toHaveBeenCalled();
  });
});

describe('comment', () => {
  it('saves by serverId, resolves with the saved comment and raises the count', async () => {
    const store = makeStore([memory('a'), memory('b')]);
    await mount(store);
    const saved = { id: 'c1', text: 'Lovely', author: { id: 'u1' }, createdAt: '2026-12-28T10:00:00Z' };
    CommentsApi.addComment.mockResolvedValue(saved);

    let result;
    await act(async () => {
      result = await latest.comment(store.get('b'), '  Lovely  ');
    });
    expect(CommentsApi.addComment).toHaveBeenCalledWith('b', 'Lovely');
    expect(result).toBe(saved);
    expect(store.get('b').responsesCount).toBe(4);
    expect(store.get('a').responsesCount).toBe(3);
  });

  it('does not raise the count before the comment is saved', async () => {
    const store = makeStore([memory('a')]);
    await mount(store);
    const call = deferred();
    CommentsApi.addComment.mockReturnValue(call.promise);
    let done;
    act(() => {
      done = latest.comment(store.get('a'), 'Hi');
    });
    expect(store.get('a').responsesCount).toBe(3);
    await act(async () => {
      call.resolve({ id: 'c1', text: 'Hi' });
      await done;
    });
    expect(store.get('a').responsesCount).toBe(4);
  });

  it('a memory with no count yet goes to 1', async () => {
    const store = makeStore([memory('a', { responsesCount: undefined })]);
    await mount(store);
    CommentsApi.addComment.mockResolvedValue({ id: 'c1', text: 'Hi' });
    await act(async () => {
      await latest.comment(store.get('a'), 'Hi');
    });
    expect(store.get('a').responsesCount).toBe(1);
  });

  it('rejects when saving fails and leaves the count alone', async () => {
    const store = makeStore([memory('a')]);
    await mount(store);
    const failure = new Error('offline');
    CommentsApi.addComment.mockRejectedValue(failure);
    await act(async () => {
      await expect(latest.comment(store.get('a'), 'Hi')).rejects.toBe(failure);
    });
    expect(store.get('a').responsesCount).toBe(3);
    expect(store.update).not.toHaveBeenCalled();
  });

  it('two quick comments each count once', async () => {
    const store = makeStore([memory('a')]);
    await mount(store);
    const one = deferred();
    const two = deferred();
    CommentsApi.addComment.mockReturnValueOnce(one.promise).mockReturnValueOnce(two.promise);
    let p1;
    let p2;
    act(() => {
      p1 = latest.comment(store.get('a'), 'One');
      p2 = latest.comment(store.get('a'), 'Two');
    });
    await act(async () => {
      two.resolve({ id: 'c2', text: 'Two' });
      one.resolve({ id: 'c1', text: 'One' });
      await Promise.all([p1, p2]);
    });
    expect(CommentsApi.addComment).toHaveBeenCalledTimes(2);
    expect(store.get('a').responsesCount).toBe(5);
  });

  it('refuses a read-only memory without a request', async () => {
    const store = makeStore([memory('a', { readOnly: true })]);
    await mount(store);
    await act(async () => {
      await expect(latest.comment(store.get('a'), 'Hi')).rejects.toThrow();
    });
    expect(CommentsApi.addComment).not.toHaveBeenCalled();
    expect(store.update).not.toHaveBeenCalled();
  });

  it('refuses empty words and a memory with no server id without a request', async () => {
    const store = makeStore([memory('a')]);
    await mount(store);
    await act(async () => {
      await expect(latest.comment(store.get('a'), '   ')).rejects.toThrow();
      await expect(latest.comment({ localId: 'x' }, 'Hi')).rejects.toThrow();
    });
    expect(CommentsApi.addComment).not.toHaveBeenCalled();
  });
});

describe('commentDeleted (086 final review, Important 1)', () => {
  it('lowers the memory count by one, by serverId', async () => {
    const store = makeStore([memory('a'), memory('b')]);
    await mount(store);
    act(() => { latest.commentDeleted(store.get('b')); });
    expect(store.get('b').responsesCount).toBe(2);
    expect(store.get('a').responsesCount).toBe(3);
  });

  it('never goes below zero', async () => {
    const store = makeStore([memory('a', { responsesCount: 0 })]);
    await mount(store);
    act(() => { latest.commentDeleted(store.get('a')); });
    expect(store.get('a').responsesCount).toBe(0);
  });

  it('leaves a memory with no server id alone', async () => {
    const store = makeStore([memory('a')]);
    await mount(store);
    act(() => { latest.commentDeleted({ localId: 'x' }); });
    expect(store.update).not.toHaveBeenCalled();
  });
});

it('returns the same functions across renders while `update` is the same', async () => {
  const store = makeStore([memory('a')]);
  let root;
  await act(async () => {
    root = renderer.create(<Probe update={store.update} />);
  });
  const first = latest;
  await act(async () => {
    root.update(<Probe update={store.update} />);
  });
  expect(latest.heart).toBe(first.heart);
  expect(latest.comment).toBe(first.comment);
  expect(latest.commentDeleted).toBe(first.commentDeleted);
});
