/**
 * Unit tests for PlacesApi.
 *
 * ApiClient is fully mocked so these tests exercise the pure request-building and
 * response-adapting logic without loading React Native networking modules.
 */

import { ApiClient } from '../ApiClient';
import {
  getPlaces,
  getPlacesWithPictures,
  getPlace,
  getPlaceYearMemories,
  getPlaceMemories,
  checkIWasHere,
  startInterview,
  updateInterview,
  completeInterview,
  createMemoryRequest,
  getMemoryRequests,
  updateMemoryRequest,
} from '../PlacesApi';

jest.mock('../ApiClient', () => ({
  ApiClient: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
  },
}));

// contracts/media-item.md: image and photos are media items, not URL strings.
const item = (id, extra = {}) => ({
  id,
  kind: 'photo',
  thumbnailUrl: `https://cdn/${id}/grid.webp`,
  displayUrl: `https://cdn/${id}/display.webp`,
  unresolved: false,
  ...extra,
});

const detailFixture = () => ({
  id: 'paris',
  name: 'Paris',
  subtitle: 'France',
  image: item('paris'),
  lat: 48.8566,
  lng: 2.3522,
  entriesCount: 2,
  lastVisited: '2023-06-15T00:00:00Z',
  iWasHere: true,
  myYears: [2023],
  years: [
    {
      year: 2023,
      avatars: ['https://cdn/a.jpg'],
      memories: [
        {
          entryId: 'e1',
          journalId: 'j1',
          authorId: 'me',
          authorName: 'Hamid Naser',
          authorAvatar: 'https://cdn/a.jpg',
          date: '2023-06-15T00:00:00Z',
          text: 'Great trip',
          photos: [item('p1'), item('p2'), item('p1')],
          isCurrentUser: true,
        },
      ],
    },
    {
      year: 2010,
      avatars: ['https://cdn/b.jpg'],
      memories: [
        {
          entryId: 'e2',
          journalId: 'j1',
          authorId: 'dad',
          authorName: 'Omar Naser',
          authorAvatar: null,
          date: '2010-04-01T00:00:00Z',
          text: null,
          photos: [],
          isCurrentUser: false,
        },
      ],
    },
  ],
});

beforeEach(() => {
  jest.clearAllMocks();
});

const listFixture = (overrides = {}) => ({
  places: [
    {
      id: 'paris',
      name: 'Paris',
      subtitle: 'France',
      image: item('paris'),
      lat: 48.8566,
      lng: 2.3522,
      entriesCount: 2,
      lastVisited: '2023-06-15T00:00:00Z',
      years: [{ year: 2023, avatars: ['https://cdn/a.jpg'] }],
      ...overrides,
    },
  ],
  totalCount: 1,
});

describe('getPlaces', () => {
  it('keeps the coordinates the list endpoint provides', async () => {
    // PlaceResponse carries Lat/Lng, and PlacesScreen gates its map preview on
    // place.location — dropping them here silently hides the map.
    ApiClient.get.mockResolvedValue(listFixture());

    const [place] = await getPlaces();

    expect(place.location).toEqual({ lat: 48.8566, lng: 2.3522 });
  });

  it('treats 0/0 coordinates as unknown', async () => {
    ApiClient.get.mockResolvedValue(listFixture({ lat: 0, lng: 0 }));
    const [place] = await getPlaces();
    expect(place.location).toBeNull();
  });

  it('reports no location when the payload omits coordinates', async () => {
    ApiClient.get.mockResolvedValue(listFixture({ lat: undefined, lng: undefined }));
    const [place] = await getPlaces();
    expect(place.location).toBeNull();
  });

  it('leaves iWasHere false — the list response has no such field', async () => {
    ApiClient.get.mockResolvedValue(listFixture());
    const [place] = await getPlaces();
    expect(place.iWasHere).toBe(false);
  });

  it('keeps the geography the server sends', async () => {
    const geography = { countryCode: 'FR', country: 'France', region: 'Ile-de-France', city: 'Paris' };
    ApiClient.get.mockResolvedValue(listFixture({ geography }));
    const [place] = await getPlaces();
    expect(place.geography).toEqual(geography);
  });

  it('fills missing geography fields with null', async () => {
    ApiClient.get.mockResolvedValue(listFixture({ geography: { country: 'France' } }));
    const [place] = await getPlaces();
    expect(place.geography).toEqual({
      countryCode: null,
      country: 'France',
      region: null,
      city: null,
    });
  });

  it.each(['named', 'pending', 'none'])('keeps status %s', async (status) => {
    ApiClient.get.mockResolvedValue(listFixture({ status }));
    const [place] = await getPlaces();
    expect(place.status).toBe(status);
  });

  it.each([undefined, null, 'bogus'])('adapts missing or unknown status (%s) to null', async (status) => {
    ApiClient.get.mockResolvedValue(listFixture({ status }));
    const [place] = await getPlaces();
    expect(place.status).toBeNull();
  });

  it('keeps a null geography null', async () => {
    ApiClient.get.mockResolvedValue(listFixture({ geography: null }));
    const [place] = await getPlaces();
    expect(place.geography).toBeNull();
  });

  it('treats an absent geography as null', async () => {
    ApiClient.get.mockResolvedValue(listFixture());
    const [place] = await getPlaces();
    expect(place.geography).toBeNull();
  });

  it('keeps each year\'s people, defaulting missing fields', async () => {
    ApiClient.get.mockResolvedValue(
      listFixture({
        years: [
          {
            year: 2023,
            people: [
              { userId: 'u1', avatar: 'a1', relations: ['self'], memoryCount: 5 },
              { userId: 'member:9', relations: ['family'] },
            ],
          },
          { year: 2020 },
        ],
      })
    );
    const [place] = await getPlaces();
    expect(place.years[0].people).toEqual([
      { userId: 'u1', avatar: 'a1', name: null, relations: ['self'], memoryCount: 5 },
      { userId: 'member:9', avatar: null, name: null, relations: ['family'], memoryCount: 0 },
    ]);
    expect(place.years[1].people).toEqual([]);
  });

  it('has no category', async () => {
    ApiClient.get.mockResolvedValue(listFixture());
    const [place] = await getPlaces();
    expect(place).not.toHaveProperty('category');
  });

  it('derives avatars from people, skipping null and ignoring the server avatars', async () => {
    ApiClient.get.mockResolvedValue(
      listFixture({
        years: [
          {
            year: 2023,
            avatars: ['https://cdn/old.jpg'],
            people: [
              { userId: 'a', avatar: 'a1', relations: ['self'], memoryCount: 1 },
              { userId: 'b', relations: ['family'], memoryCount: 1 },
              { userId: 'c', avatar: 'c1', relations: ['friend'], memoryCount: 1 },
            ],
          },
        ],
      })
    );
    const [place] = await getPlaces();
    expect(place.years[0].avatars).toEqual(['a1', 'c1']);
  });

  it('derives memoryCount as the sum of people counts', async () => {
    ApiClient.get.mockResolvedValue(
      listFixture({
        years: [
          {
            year: 2023,
            people: [
              { userId: 'a', relations: ['self'], memoryCount: 5 },
              { userId: 'b', relations: ['family'], memoryCount: 5 },
              { userId: 'c', relations: ['friend'], memoryCount: 4 },
            ],
          },
        ],
      })
    );
    const [place] = await getPlaces();
    expect(place.years[0].memoryCount).toBe(14);
    expect(place.years[0].hasUntoldStory).toBe(false);
  });

  it('leaves the image null when nobody has photographed the place', async () => {
    // This used to be an Unsplash travel shot, so an unphotographed place in Amman
    // showed a stranger's picture of somewhere else beside a real family memory.
    // PlacesScreen draws a monogram from the place's own name instead.
    ApiClient.get.mockResolvedValue({
      places: [{ id: 'p2', name: 'Amman', image: null, years: [] }],
    });

    const [place] = await getPlaces();

    expect(place.image).toBeNull();
  });

  describe('failure classification (FR-019 / FR-020)', () => {
    // ApiClient is mocked wholesale, so build an ApiError-shaped error by hand.
    class FakeApiError extends Error {
      constructor(message, status, code, data = null) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.data = data;
      }
    }

    it('marks a 503 connections_unavailable with CONNECTIONS_UNAVAILABLE, keeping status and data', async () => {
      const data = { reason: 'connections_unavailable' };
      ApiClient.get.mockRejectedValue(new FakeApiError('Service Unavailable', 503, 'HTTP_503', data));

      const err = await getPlaces().catch((e) => e);

      expect(err).toBeInstanceOf(FakeApiError);
      expect(err.code).toBe('CONNECTIONS_UNAVAILABLE');
      expect(err.status).toBe(503);
      expect(err.data).toEqual(data);
    });

    it('leaves a 503 with another reason unchanged', async () => {
      const original = new FakeApiError('Service Unavailable', 503, 'HTTP_503', { reason: 'other' });
      ApiClient.get.mockRejectedValue(original);

      const err = await getPlaces().catch((e) => e);

      expect(err).toBe(original);
      expect(err.code).toBe('HTTP_503');
    });

    it('leaves a 503 with no body unchanged', async () => {
      const original = new FakeApiError('Service Unavailable', 503, 'HTTP_503', null);
      ApiClient.get.mockRejectedValue(original);
      const err = await getPlaces().catch((e) => e);
      expect(err).toBe(original);
      expect(err.code).toBe('HTTP_503');
    });

    it('leaves a network error unchanged', async () => {
      const original = new TypeError('Network request failed');
      ApiClient.get.mockRejectedValue(original);

      const err = await getPlaces().catch((e) => e);

      expect(err).toBe(original);
      expect(err.code).toBeUndefined();
    });
  });

  it('still uses the photograph when there is one', async () => {
    // The other half: removing the invented photo must not lose the real one.
    ApiClient.get.mockResolvedValue({
      places: [{ id: 'p1', name: 'Paris', image: item('paris'), years: [] }],
    });

    const [place] = await getPlaces();

    expect(place.image).toEqual(item('paris'));
    expect(place.photos).toEqual([item('paris')]);
  });

});

describe('media-item shape (contracts/media-item.md)', () => {
  it('keeps an unresolved reference as an item with no urls, never a string', async () => {
    ApiClient.get.mockResolvedValue({
      places: [{ id: 'p', name: 'X', image: { id: null, kind: 'photo', thumbnailUrl: null, displayUrl: null, unresolved: true }, years: [] }],
    });
    const [place] = await getPlaces();
    expect(place.image.unresolved).toBe(true);
    expect(place.image.id).toBeNull();
  });

  // I3 / MEDIA-Q3 option A: `originalUrl` is present only for the media's owner. It must
  // survive the adapters onto every list surface, and its absence must stay an absence.
  it('carries the owner-only originalUrl on image, photos and memory media; omitted stays omitted', async () => {
    const mine = item('mine', { originalUrl: 'https://cdn/mine/original.heic' });
    ApiClient.get.mockResolvedValue({ places: [{ id: 'p', name: 'X', image: mine, years: [] }] });
    const [place] = await getPlaces();
    expect(place.image.originalUrl).toBe('https://cdn/mine/original.heic');
    expect(place.photos[0].originalUrl).toBe('https://cdn/mine/original.heic');

    const detail = detailFixture();
    detail.years[0].memories[0].photos = [mine, item('theirs')];
    ApiClient.get.mockResolvedValue(detail);
    const adapted = await getPlace('paris');
    const [mineOut, theirsOut] = adapted.years[0].memories[0].media;
    expect(mineOut.originalUrl).toBe('https://cdn/mine/original.heic');
    expect('originalUrl' in theirsOut).toBe(false);
    expect(adapted.photos.find((p) => p.id === 'mine').originalUrl).toBe('https://cdn/mine/original.heic');
    expect('originalUrl' in adapted.photos.find((p) => p.id === 'theirs')).toBe(false);
  });
});

describe('046 T022: the memory-level Added later flag', () => {
  it('keeps addedLater on a memory, false when the Hub sends none', async () => {
    const detail = detailFixture();
    detail.years[0].memories[0].addedLater = true;
    ApiClient.get.mockResolvedValue(detail);
    const place = await getPlace('paris');
    expect(place.years[0].memories[0].addedLater).toBe(true);
    expect(place.years[1].memories[0].addedLater).toBe(false);
  });
});

describe('048 T026: the memory-level readOnly flag', () => {
  it('keeps readOnly true, and reads false or absent as false', async () => {
    const detail = detailFixture();
    detail.years[0].memories[0].readOnly = true;
    detail.years[1].memories[0].readOnly = false;
    ApiClient.get.mockResolvedValue(detail);
    const place = await getPlace('paris');
    expect(place.years[0].memories[0].readOnly).toBe(true);
    expect(place.years[1].memories[0].readOnly).toBe(false);
    const plain = detailFixture();
    delete plain.years[0].memories[0].readOnly;
    ApiClient.get.mockResolvedValue(plain);
    expect((await getPlace('paris')).years[0].memories[0].readOnly).toBe(false);
  });
});

describe('053 T024: the storyOf passthrough', () => {
  it('keeps storyOf when the Hub sends it, null when it does not', async () => {
    const detail = detailFixture();
    detail.years[0].memories[0].storyOf = { id: 'omar', name: 'Omar', isMe: true };
    ApiClient.get.mockResolvedValue(detail);
    const place = await getPlace('paris');
    expect(place.years[0].memories[0].storyOf).toEqual({ id: 'omar', name: 'Omar', isMe: true });
    // Nothing set on the fixture's second memory -- absent reads as null, not undefined.
    expect(place.years[1].memories[0].storyOf).toBeNull();
  });

  it('defaults a missing name or isMe rather than dropping the field', async () => {
    const detail = detailFixture();
    detail.years[0].memories[0].storyOf = { id: 'omar' };
    ApiClient.get.mockResolvedValue(detail);
    const place = await getPlace('paris');
    expect(place.years[0].memories[0].storyOf).toEqual({ id: 'omar', name: null, isMe: false });
  });
});

describe('getPlace', () => {
  it('calls the versioned detail endpoint and adapts the response', async () => {
    ApiClient.get.mockResolvedValue(detailFixture());

    const place = await getPlace('paris');

    expect(ApiClient.get).toHaveBeenCalledTimes(1);
    expect(ApiClient.get.mock.calls[0][0]).toContain('/api/v1/places/paris');

    expect(place.id).toBe('paris');
    expect(place.location).toEqual({ lat: 48.8566, lng: 2.3522 });
    expect(place.iWasHere).toBe(true);
    expect(place.myYears).toEqual([2023]);
    expect(place.years).toHaveLength(2);
    expect(place.years[0].memoryCount).toBe(1);
    expect(place.years[0].memories[0].caption).toBe('Great trip');
    // photos are media items collected from all memories, de-duplicated by media id.
    expect(place.photos).toEqual([item('p1'), item('p2')]);
    expect(place.image).toEqual(item('paris'));
  });

  it('throws when the place is not found', async () => {
    ApiClient.get.mockResolvedValue(null);
    await expect(getPlace('missing')).rejects.toThrow('Place not found');
  });
});

describe('getPlaceYearMemories', () => {
  it('returns adapted memories for the requested year only', async () => {
    ApiClient.get.mockResolvedValue(detailFixture());

    const memories = await getPlaceYearMemories('paris', 2023);

    expect(memories).toHaveLength(1);
    const m = memories[0];
    expect(m.id).toBe('e1');
    expect(m.year).toBe(2023);
    expect(m.author).toEqual({
      id: 'me',
      name: 'Hamid Naser',
      firstName: 'Hamid',
      avatar: 'https://cdn/a.jpg',
    });
    // Media items, not URL strings. `uri` stays as the display copy for the older detail
    // views that read it; it is never the original.
    expect(m.media.map((x) => x.id)).toEqual(['p1', 'p2', 'p1']);
    expect(m.media[0]).toMatchObject({
      id: 'p1',
      kind: 'photo',
      type: 'photo',
      thumbnailUrl: 'https://cdn/p1/grid.webp',
      displayUrl: 'https://cdn/p1/display.webp',
      unresolved: false,
    });
    expect(m.media[0].uri).toBe('https://cdn/p1/display.webp');
    expect(m.isCurrentUser).toBe(true);
  });

  it('returns an empty array for a year with no memories', async () => {
    ApiClient.get.mockResolvedValue(detailFixture());
    expect(await getPlaceYearMemories('paris', 1999)).toEqual([]);
  });
});

describe('getPlaceMemories', () => {
  it('flattens memories across all years', async () => {
    ApiClient.get.mockResolvedValue(detailFixture());
    const memories = await getPlaceMemories('paris');
    expect(memories.map((m) => m.id)).toEqual(['e1', 'e2']);
  });
});

describe('checkIWasHere', () => {
  it('returns the iWasHere flag and my years from the detail', async () => {
    ApiClient.get.mockResolvedValue(detailFixture());
    expect(await checkIWasHere('paris')).toEqual({ iWasHere: true, myYears: [2023] });
  });
});

describe('interview endpoints', () => {
  it('startInterview posts to the interviews endpoint', async () => {
    ApiClient.post.mockResolvedValue({ id: 'i1', status: 'draft' });

    await startInterview({ intervieweeId: 'grandpa', placeId: 'paris', placeName: 'Paris' });

    const [url, body] = ApiClient.post.mock.calls[0];
    expect(url).toContain('/api/v1/interviews');
    expect(body).toMatchObject({ intervieweeId: 'grandpa', placeId: 'paris', placeName: 'Paris' });
  });

  it('updateInterview puts to the interview id endpoint', async () => {
    ApiClient.put.mockResolvedValue({ id: 'i1' });
    await updateInterview('i1', { status: 'complete' });
    const [url, body] = ApiClient.put.mock.calls[0];
    expect(url).toContain('/api/v1/interviews/i1');
    expect(body).toEqual({ status: 'complete' });
  });

  it('completeInterview posts to the complete endpoint', async () => {
    ApiClient.post.mockResolvedValue({ interview: { id: 'i1' }, journalEntryId: null });
    await completeInterview('i1');
    expect(ApiClient.post.mock.calls[0][0]).toContain('/api/v1/interviews/i1/complete');
  });

  // 053 T016, contracts/api.md: the optional `{ visibility?, audience? }` body, forwarded
  // verbatim -- `InterviewModeScreen`'s finish step builds it, this just carries it.
  it('completeInterview with no second argument sends no body, same as before this parameter existed', async () => {
    ApiClient.post.mockResolvedValue({ interview: { id: 'i1' }, journalEntryId: null });
    await completeInterview('i1');
    expect(ApiClient.post.mock.calls[0][1]).toBeNull();
  });

  it('completeInterview forwards a chosen visibility', async () => {
    ApiClient.post.mockResolvedValue({ interview: { id: 'i1' }, journalEntryId: 'e1' });
    await completeInterview('i1', { visibility: 'family' });
    expect(ApiClient.post.mock.calls[0][1]).toEqual({ visibility: 'family' });
  });

  it('completeInterview forwards a hand-picked audience', async () => {
    ApiClient.post.mockResolvedValue({ interview: { id: 'i1' }, journalEntryId: 'e1' });
    await completeInterview('i1', { audience: { kind: 'people', userIds: ['p1', 'p2'] } });
    expect(ApiClient.post.mock.calls[0][1]).toEqual({ audience: { kind: 'people', userIds: ['p1', 'p2'] } });
  });
});

describe('memory request endpoints', () => {
  it('createMemoryRequest posts the request body', async () => {
    ApiClient.post.mockResolvedValue({ id: 'r1', status: 'pending' });

    await createMemoryRequest({
      placeId: 'paris',
      requestedFromId: 'grandpa',
      placeName: 'Paris',
      message: 'Tell me!',
    });

    const [url, body] = ApiClient.post.mock.calls[0];
    expect(url).toContain('/api/v1/memory-requests');
    expect(body).toEqual({
      placeId: 'paris',
      requestedFromId: 'grandpa',
      placeName: 'Paris',
      message: 'Tell me!',
    });
  });

  it('createMemoryRequest includes aboutEntryId when asking about a specific memory', async () => {
    ApiClient.post.mockResolvedValue({ id: 'r1', status: 'pending' });

    await createMemoryRequest({
      placeId: 'paris',
      requestedFromId: 'grandpa',
      placeName: 'Paris',
      message: 'Tell me!',
      aboutEntryId: 'e1',
    });

    const [, body] = ApiClient.post.mock.calls[0];
    expect(body.aboutEntryId).toBe('e1');
  });

  it('createMemoryRequest marks a 404 not_available response', async () => {
    const err = new Error('not available');
    err.status = 404;
    err.data = { code: 'not_available' };
    ApiClient.post.mockRejectedValue(err);

    await expect(
      createMemoryRequest({ placeId: 'paris', requestedFromId: 'stranger', placeName: 'Paris', message: 'Hi' })
    ).rejects.toMatchObject({ code: 'NOT_AVAILABLE' });
  });

  it('createMemoryRequest marks a 503 connections_unavailable response', async () => {
    const err = new Error('unavailable');
    err.status = 503;
    err.data = { reason: 'connections_unavailable' };
    ApiClient.post.mockRejectedValue(err);

    await expect(
      createMemoryRequest({ placeId: 'paris', requestedFromId: 'grandpa', placeName: 'Paris', message: 'Hi' })
    ).rejects.toMatchObject({ code: 'CONNECTIONS_UNAVAILABLE' });
  });

  it('getMemoryRequests builds the type query and returns the requests array', async () => {
    ApiClient.get.mockResolvedValue({ requests: [{ id: 'r1' }], totalCount: 1, pendingCount: 1 });

    const result = await getMemoryRequests({ type: 'received' });

    expect(ApiClient.get.mock.calls[0][0]).toContain('/api/v1/memory-requests?type=received');
    expect(result).toEqual([{ id: 'r1' }]);
  });

  it('getMemoryRequests returns an empty array when the payload is empty', async () => {
    ApiClient.get.mockResolvedValue(null);
    expect(await getMemoryRequests()).toEqual([]);
  });

  it('updateMemoryRequest puts status and memoryId', async () => {
    ApiClient.put.mockResolvedValue({ id: 'r1', status: 'fulfilled' });

    await updateMemoryRequest('r1', { status: 'fulfilled', memoryId: 'entry_1' });

    const [url, body] = ApiClient.put.mock.calls[0];
    expect(url).toContain('/api/v1/memory-requests/r1');
    expect(body).toEqual({ status: 'fulfilled', memoryId: 'entry_1' });
  });
});

// 077 T029: covers, person names and the approved-picture list (contracts/places-api.md).
describe('getPlaces: 077 covers, names, pictures', () => {
  const picture = {
    kind: 'city',
    key: 'US/KS/Lenexa',
    role: 'banner',
    imageUrl: 'https://cdn/pp/lenexa.webp',
    thumbnailUrl: 'https://cdn/pp/lenexa-t.webp',
    creator: 'Kelseyneth',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Lenexa.jpg',
  };

  it('maps covers for each audience', async () => {
    ApiClient.get.mockResolvedValue(
      listFixture({
        image: 'https://cdn/e.jpg',
        covers: { everyone: 'https://cdn/e.jpg', family: 'https://cdn/f.jpg', friends: null },
      })
    );
    const [place] = await getPlaces();
    expect(place.covers).toEqual({
      everyone: 'https://cdn/e.jpg',
      family: 'https://cdn/f.jpg',
      friends: null,
    });
  });

  it('defaults covers to image for everyone and null for the rest when absent', async () => {
    ApiClient.get.mockResolvedValue(listFixture({ image: 'https://cdn/e.jpg' }));
    const [place] = await getPlaces();
    expect(place.covers).toEqual({ everyone: 'https://cdn/e.jpg', family: null, friends: null });
    expect(place.image).toBe('https://cdn/e.jpg');
  });

  it('defaults covers to all null when there is no image and no covers', async () => {
    ApiClient.get.mockResolvedValue(listFixture({ image: null }));
    const [place] = await getPlaces();
    expect(place.covers).toEqual({ everyone: null, family: null, friends: null });
  });

  it('fills missing cover keys with safe defaults', async () => {
    ApiClient.get.mockResolvedValue(
      listFixture({ image: 'https://cdn/e.jpg', covers: { family: 'https://cdn/f.jpg' } })
    );
    const [place] = await getPlaces();
    expect(place.covers).toEqual({
      everyone: 'https://cdn/e.jpg',
      family: 'https://cdn/f.jpg',
      friends: null,
    });
  });

  it('maps a person name and defaults a missing name to null', async () => {
    ApiClient.get.mockResolvedValue(
      listFixture({
        years: [
          {
            year: 2024,
            people: [
              { userId: 'u1', avatar: null, name: 'Sami Khan', relations: ['family'], memoryCount: 6 },
              { userId: 'u2', avatar: null, relations: [], memoryCount: 1 },
              { userId: 'u3', avatar: null, name: null, relations: [], memoryCount: 1 },
            ],
          },
        ],
      })
    );
    const [place] = await getPlaces();
    const people = place.years[0].people;
    expect(people[0]).toMatchObject({ userId: 'u1', name: 'Sami Khan', memoryCount: 6 });
    expect(people[1].name).toBeNull();
    expect(people[2].name).toBeNull();
  });

  // 077 T034 (review finding from T032): the Everyone "Most recent" tie-break reads lastVisited.
  it('keeps lastVisited, null when the Hub sends none', async () => {
    ApiClient.get.mockResolvedValue(listFixture({ lastVisited: '2025-06-01T10:00:00Z' }));
    expect((await getPlaces())[0].lastVisited).toBe('2025-06-01T10:00:00Z');
    ApiClient.get.mockResolvedValue(listFixture({ lastVisited: undefined }));
    expect((await getPlaces())[0].lastVisited).toBeNull();
  });

  it('getPlacesWithPictures returns places and the pictures list', async () => {
    ApiClient.get.mockResolvedValue({ ...listFixture(), pictures: [picture] });
    const { places, pictures } = await getPlacesWithPictures();
    expect(places).toHaveLength(1);
    expect(pictures).toEqual([picture]);
  });

  it('defaults pictures to an empty list when absent or not a list', async () => {
    ApiClient.get.mockResolvedValue(listFixture());
    expect((await getPlacesWithPictures()).pictures).toEqual([]);
    ApiClient.get.mockResolvedValue({ ...listFixture(), pictures: null });
    expect((await getPlacesWithPictures()).pictures).toEqual([]);
  });

  it('keeps getPlaces returning the plain list of places', async () => {
    ApiClient.get.mockResolvedValue({ ...listFixture(), pictures: [picture] });
    const result = await getPlaces();
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(1);
  });
});
