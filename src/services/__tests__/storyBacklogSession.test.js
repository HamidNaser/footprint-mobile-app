/**
 * 046 T012 -- the writing session's list, held in a module so it outlives `navigation.replace`.
 *
 * Next is picked here, on the phone, from the list loaded when writing started plus the ids
 * written or skipped since -- so it works offline and before the save has synced (SC-002).
 * The order is data-model.md's: memory date newest first, then id (newest first, as the Hub
 * orders ObjectIds); "after" a memory means the first one sorting after its (date, id),
 * wrapping to the newest.
 */

jest.mock('../../api/StoryBacklogApi', () => ({
  __esModule: true,
  getStoryBacklog: jest.fn(),
}));

import { getStoryBacklog } from '../../api/StoryBacklogApi';
import storyBacklogSession, { memoryLine } from '../storyBacklogSession';

const m = (entryId, date, extra = {}) => ({
  entryId,
  journalId: 'j1',
  placeName: 'Toronto Zoo',
  date,
  datePrecision: 'day',
  photoCount: 3,
  thumbnailUrl: null,
  ...extra,
});

// Grouped by place, as the Hub sends it -- so the flat order is NOT the order in the payload.
const backlog = () => ({
  count: 5,
  skippedCount: 1,
  latestImportId: 'b1',
  next: null,
  places: [
    { placeId: 'zoo', placeName: 'Toronto Zoo', memories: [m('a5', '2019-06-14'), m('a1', '2015-03-01')] },
    {
      placeId: null,
      placeName: null,
      memories: [m('b9', '2019-06-14', { placeName: null }), m('b2', '2017-07-07', { placeName: null })],
    },
    { placeId: 'paris', placeName: 'Paris', memories: [m('c3', '2016-01-01')] },
  ],
  skipped: [m('s1', '2018-01-01')],
});

beforeEach(() => {
  jest.clearAllMocks();
  storyBacklogSession.reset();
});

describe('storyBacklogSession: the order of Next', () => {
  beforeEach(() => storyBacklogSession.start(backlog()));

  it('orders the whole list by date newest first, then id newest first, across places', () => {
    expect(storyBacklogSession.memories().map((x) => x.entryId)).toEqual([
      'b9', 'a5', 'b2', 'c3', 'a1',
    ]);
  });

  it('never offers a skipped memory', () => {
    expect(storyBacklogSession.find('s1')).toBeNull();
  });

  it('Next after a memory is the one after it in that order', () => {
    expect(storyBacklogSession.nextAfter('b9').entryId).toBe('a5');
    expect(storyBacklogSession.nextAfter('a5').entryId).toBe('b2');
    expect(storyBacklogSession.nextAfter('c3').entryId).toBe('a1');
  });

  it('wraps to the newest after the last one', () => {
    expect(storyBacklogSession.nextAfter('a1').entryId).toBe('b9');
  });

  it('skips what was written or skipped this session', () => {
    storyBacklogSession.markWritten('a5');
    storyBacklogSession.markSkipped('b2');
    expect(storyBacklogSession.nextAfter('b9').entryId).toBe('c3');
    expect(storyBacklogSession.isDone('a5')).toBe(true);
    expect(storyBacklogSession.isDone('b9')).toBe(false);
  });

  it('works from a memory just written, even though it is no longer offered', () => {
    storyBacklogSession.markWritten('b2');
    expect(storyBacklogSession.nextAfter('b2').entryId).toBe('c3');
  });

  it('places a memory not in the list by its own (date, id)', () => {
    expect(storyBacklogSession.nextAfter({ entryId: 'zz', date: '2017-01-01' }).entryId).toBe('c3');
    // Unknown and undated: the newest.
    expect(storyBacklogSession.nextAfter('zz').entryId).toBe('b9');
  });

  it('never offers the current memory as its own Next', () => {
    ['a5', 'b2', 'c3', 'a1'].forEach((id) => storyBacklogSession.markWritten(id));
    expect(storyBacklogSession.nextAfter('b9')).toBeNull();
  });

  it('never offers a memory marked gone (deleted elsewhere), and Next moves past it', () => {
    storyBacklogSession.markGone('a5');
    expect(storyBacklogSession.isDone('a5')).toBe(true);
    expect(storyBacklogSession.nextAfter('b9').entryId).toBe('b2');
  });

  it('says nothing is left once everything is written or skipped', () => {
    ['b9', 'a5', 'b2', 'c3', 'a1'].forEach((id) => storyBacklogSession.markWritten(id));
    expect(storyBacklogSession.nextAfter('a1')).toBeNull();
  });
});

describe('storyBacklogSession: loading', () => {
  it('is empty until started, and Next is then null', () => {
    expect(storyBacklogSession.isLoaded()).toBe(false);
    expect(storyBacklogSession.nextAfter('x')).toBeNull();
  });

  it('ensureLoaded fetches once and keeps the list', async () => {
    getStoryBacklog.mockResolvedValue(backlog());

    await storyBacklogSession.ensureLoaded();
    await storyBacklogSession.ensureLoaded();

    expect(getStoryBacklog).toHaveBeenCalledTimes(1);
    expect(storyBacklogSession.isLoaded()).toBe(true);
  });

  it('a failed load throws and leaves the session unloaded, so the next try fetches again', async () => {
    getStoryBacklog.mockRejectedValueOnce(new Error('offline'));
    await expect(storyBacklogSession.ensureLoaded()).rejects.toThrow('offline');
    expect(storyBacklogSession.isLoaded()).toBe(false);

    getStoryBacklog.mockResolvedValueOnce(backlog());
    await storyBacklogSession.ensureLoaded();
    expect(storyBacklogSession.isLoaded()).toBe(true);
  });

  it('starting again forgets what was written in the previous session', () => {
    storyBacklogSession.start(backlog());
    storyBacklogSession.markWritten('a5');
    storyBacklogSession.start(backlog());
    expect(storyBacklogSession.isDone('a5')).toBe(false);
  });

  it('an empty backlog is loaded, and Next is null', () => {
    storyBacklogSession.start({ count: 0, places: [], skipped: [] });
    expect(storyBacklogSession.isLoaded()).toBe(true);
    expect(storyBacklogSession.nextAfter('anything')).toBeNull();
  });
});

describe('memoryLine', () => {
  it('reads "place · date · N photos"', () => {
    expect(memoryLine(m('a', '2019-06-14', { photoCount: 22 }))).toBe(
      'Toronto Zoo · 14 June 2019 · 22 photos',
    );
  });

  it('says "Unknown place" for no place, "1 photo" for one, and honours precision', () => {
    expect(
      memoryLine(m('a', '1978-01-01', { placeName: null, photoCount: 1, datePrecision: 'year' })),
    ).toBe('Unknown place · 1978 · 1 photo');
    expect(memoryLine(m('a', '1998-07-01', { datePrecision: 'month', photoCount: 0 }))).toBe(
      'Toronto Zoo · July 1998 · 0 photos',
    );
  });

  it('is null with nothing to describe', () => {
    expect(memoryLine(null)).toBeNull();
  });
});

describe('storyBacklogSession: the written set (090 T006)', () => {
  it('isWritten is false for anything not written', () => {
    expect(storyBacklogSession.isWritten('a5')).toBe(false);
    expect(storyBacklogSession.isWritten(undefined)).toBe(false);
  });

  it('markWritten fills it, and start() keeps it', () => {
    storyBacklogSession.start(backlog());
    storyBacklogSession.markWritten('a5');
    expect(storyBacklogSession.isWritten('a5')).toBe(true);
    storyBacklogSession.start(backlog());
    expect(storyBacklogSession.isWritten('a5')).toBe(true);
    // The existing marks are still cleared on each read.
    expect(storyBacklogSession.isDone('a5')).toBe(false);
  });

  it('reset() clears it', () => {
    storyBacklogSession.markWritten('a5');
    storyBacklogSession.reset();
    expect(storyBacklogSession.isWritten('a5')).toBe(false);
  });

  it('markSkipped and markGone do not fill it', () => {
    storyBacklogSession.markSkipped('b2');
    storyBacklogSession.markGone('c3');
    expect(storyBacklogSession.isWritten('b2')).toBe(false);
    expect(storyBacklogSession.isWritten('c3')).toBe(false);
  });

  it('ignores an empty id', () => {
    storyBacklogSession.markWritten(null);
    expect(storyBacklogSession.isWritten(null)).toBe(false);
  });
});

describe('storyBacklogSession: Next never offers a memory written on this phone (090 final review)', () => {
  it('skips a written memory after the list is read again, while the server still lists it', () => {
    storyBacklogSession.start(backlog());
    storyBacklogSession.markWritten('a5');
    // Back to the list: the focus re-read starts the session again, and the server still lists a5
    // because the saved words have not synced yet.
    storyBacklogSession.start(backlog());
    expect(storyBacklogSession.nextAfter('b9').entryId).toBe('b2');
  });

  it('says nothing is left when the only other listed memory was written on this phone', () => {
    storyBacklogSession.start({ count: 2, places: [{ placeId: 'p', memories: [m('x1', '2020-01-01'), m('x2', '2019-01-01')] }], skipped: [] });
    storyBacklogSession.markWritten('x1');
    storyBacklogSession.start({ count: 2, places: [{ placeId: 'p', memories: [m('x1', '2020-01-01'), m('x2', '2019-01-01')] }], skipped: [] });
    expect(storyBacklogSession.nextAfter('x2')).toBeNull();
  });
});
