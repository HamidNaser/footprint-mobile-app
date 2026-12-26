/**
 * eventsData, event memories (feature 070 T043): the adapted shape of a memory and the pictures
 * the "Memories from this day" block shows (FR-010).
 */
import { adaptEventMemory, memoryPhotos, blockPictures, EVENT_BLOCK_PICTURES } from '../eventsData';

const photoBlock = (id, urls) => ({
  id, type: 'photo', media: urls.map((u, i) => ({ id: `${id}-${i}`, url: u, thumbnailUrl: `${u}?t` })),
});
const memory = (id, blocks, extra = {}) => ({
  id, date: '2026-12-06', userId: 'u1', author: { id: 'u1', name: 'Mira' }, contentBlocks: blocks, ...extra,
});

describe('adaptEventMemory', () => {
  it('maps the usual entry shape and keeps isMine and eventAudience', () => {
    const m = adaptEventMemory(memory('m1', [], { isMine: true, eventAudience: 'only_me', commentsCount: 2 }));
    expect(m).toMatchObject({
      serverId: 'm1', localId: 'm1', date: '2026-12-06', isMine: true, eventAudience: 'only_me', responsesCount: 2,
      author: { id: 'u1', name: 'Mira' },
    });
  });

  it('keeps the civil date verbatim and defaults to not mine, no event audience', () => {
    const m = adaptEventMemory(memory('m1', []));
    expect(m.date).toBe('2026-12-06');
    expect(m.isMine).toBe(false);
    expect(m.eventAudience).toBeNull();
  });

  it('ignores an event audience it does not know', () => {
    expect(adaptEventMemory(memory('m1', [], { eventAudience: 'public' })).eventAudience).toBeNull();
  });

  it('carries the like counts when the server sends them', () => {
    const m = adaptEventMemory(memory('m1', [], { likesCount: 4, likedByMe: true }));
    expect(m).toMatchObject({ likesCount: 4, likedByMe: true });
  });
});

describe('memoryPhotos', () => {
  it('lists photo urls in order, thumbnails first, across photo blocks only', () => {
    const m = adaptEventMemory(memory('m1', [
      { id: 't', type: 'text', content: 'hi' },
      photoBlock('b1', ['a', 'b']),
      { id: 'v', type: 'video', media: [{ id: 'v1', url: 'vid' }] },
      photoBlock('b2', ['c']),
    ]));
    expect(memoryPhotos(m)).toEqual(['a?t', 'b?t', 'c?t']);
  });

  it('gives nothing for a memory with no photo', () => {
    expect(memoryPhotos(adaptEventMemory(memory('m1', [{ id: 't', type: 'text', content: 'hi' }])))).toEqual([]);
  });
});

describe('blockPictures', () => {
  const mem = (id, n) => adaptEventMemory(memory(id, n ? [photoBlock(`${id}b`, Array.from({ length: n }, (_, i) => `${id}p${i + 1}`))] : []));

  it('is three at most', () => {
    expect(EVENT_BLOCK_PICTURES).toBe(3);
    expect(blockPictures([mem('a', 2), mem('b', 2), mem('c', 2), mem('d', 2)])).toHaveLength(3);
  });

  it('takes the first photos of the newest memories first', () => {
    expect(blockPictures([mem('a', 3), mem('b', 3), mem('c', 3)])).toEqual(['ap1?t', 'bp1?t', 'cp1?t']);
  });

  it('skips a memory with no photo and still counts the others', () => {
    expect(blockPictures([mem('a', 0), mem('b', 1), mem('c', 1), mem('d', 1)])).toEqual(['bp1?t', 'cp1?t', 'dp1?t']);
  });

  it('then takes second photos, newest first, when fewer than three memories have photos', () => {
    expect(blockPictures([mem('a', 3), mem('b', 2)])).toEqual(['ap1?t', 'bp1?t', 'ap2?t']);
  });

  it('never gives more than there are', () => {
    expect(blockPictures([mem('a', 1)])).toEqual(['ap1?t']);
    expect(blockPictures([mem('a', 0)])).toEqual([]);
    expect(blockPictures([])).toEqual([]);
  });
});
