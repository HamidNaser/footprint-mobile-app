/**
 * SocialService (013 T041) -- what another person's memory keeps on its way into a card.
 *
 * `adaptBlock` is a whitelist, and on `release/1.0` that whitelist drops `location` and would
 * drop `capturedAt`. Those two fields are exactly what the map under a memory is drawn from
 * (FR-022..FR-026) and what its pieces are ordered by (FR-028, FR-029), so without them the
 * map would appear only on the viewer's *own* memories -- US3-1 says it appears for anyone
 * allowed to see the memory (research R10, quickstart M11).
 *
 * Two rules the tests below exist to hold:
 *
 * 1. **The phone passes a location through exactly as the API sent it, and never re-derives
 *    its precision.** The server has already coarsened every location for this particular
 *    viewer, and that server-side coarsening is what satisfies FR-026. A phone that rounded,
 *    renamed or re-shaped the value would either leak precision the viewer may not have or
 *    quietly degrade one the viewer may. Neither is the phone's call to make.
 * 2. **`serverUpdatedAt` is the server's own `updatedAt`, or nothing at all.** It is the
 *    reference the read-time plausibility rule compares a capture moment against (FR-029): a
 *    moment later than the server's last save, beyond a small tolerance, cannot be true and
 *    must not order pieces. Falling back to `Date.now()` would make that threshold depend on
 *    *when this phone happened to look*, so two phones opening the same memory would order it
 *    differently and break SC-007. Absent means "no threshold", which is what the own-memory
 *    path already stores as NULL (`JournalRepository.createFromServer`, research R2/R15).
 *
 * `adaptBlock` is private, so it is exercised the only way the app reaches it: through
 * `adaptEntry`'s `contentBlocks`.
 */

import { adaptEntry, getPersonProfile } from '../SocialService';

// A location as the Hub returns it (`LocationResponse`): lat, lng, name, address -- already
// coarsened for this viewer. The decimals are deliberate: they are what must survive.
const BUS_STOP = { lat: 51.5009123, lng: -0.1420456, name: 'Elm St', address: 'Elm St, London' };
const PLATFORM = { lat: 51.5101987, lng: -0.1340555, name: 'Central Station', address: null };

const entryWith = (contentBlocks, extra = {}) =>
  adaptEntry({
    id: 'e1',
    journalId: 'j1',
    userId: 'u1',
    date: '2026-11-01',
    createdAt: '2026-11-01T14:40:00.000Z',
    contentBlocks,
    ...extra,
  });

describe('adaptBlock keeps a block\'s place and capture moment', () => {
  it('keeps a block-level location exactly as the API sent it, every decimal and field', () => {
    const [block] = entryWith([
      { id: 'b1', type: 'text', content: 'Rain on the bus windows', location: BUS_STOP },
    ]).contentBlocks;

    expect(block.location).toEqual(BUS_STOP);
  });

  it('keeps a block-level capturedAt as the exact string it was given', () => {
    const [block] = entryWith([
      { id: 'b1', type: 'text', content: 'note', capturedAt: '2026-11-01T14:41:07.120Z' },
    ]).contentBlocks;

    expect(block.capturedAt).toBe('2026-11-01T14:41:07.120Z');
  });

  it('carries null rather than undefined when a block has neither', () => {
    const [block] = entryWith([{ id: 'b1', type: 'text', content: 'note' }]).contentBlocks;

    expect(block.location).toBeNull();
    expect(block.capturedAt).toBeNull();
  });
});

describe('adaptBlock keeps each media item\'s own place and capture moment', () => {
  const photos = [
    {
      id: 'b2',
      type: 'photos',
      location: BUS_STOP,
      media: [
        {
          id: 'm1',
          url: 'https://cdn/a.jpg',
          thumbnailUrl: 'https://cdn/a-grid.webp',
          width: 3024,
          height: 4032,
          location: BUS_STOP,
          capturedAt: '2026-11-01T14:57:02.004Z',
        },
        {
          id: 'm2',
          url: 'https://cdn/b.jpg',
          width: 3024,
          height: 4032,
          location: PLATFORM,
          capturedAt: '2026-11-01T14:58:10.511Z',
        },
      ],
    },
  ];

  it('keeps a per-photo location, so two photos a street apart stay a street apart', () => {
    const [block] = entryWith(photos).contentBlocks;

    expect(block.media[0].location).toEqual(BUS_STOP);
    expect(block.media[1].location).toEqual(PLATFORM);
  });

  it('keeps each photo\'s capturedAt as the exact string it was given', () => {
    const [block] = entryWith(photos).contentBlocks;

    expect(block.media[0].capturedAt).toBe('2026-11-01T14:57:02.004Z');
    expect(block.media[1].capturedAt).toBe('2026-11-01T14:58:10.511Z');
  });

  it('carries null rather than undefined when a media item has neither', () => {
    const [block] = entryWith([
      { id: 'b2', type: 'photos', media: [{ id: 'm1', url: 'https://cdn/a.jpg' }] },
    ]).contentBlocks;

    expect(block.media[0].location).toBeNull();
    expect(block.media[0].capturedAt).toBeNull();
  });

  it('still maps the rest of a block and its media as before', () => {
    const [block] = entryWith([
      {
        id: 'b3',
        type: 'audio',
        content: null,
        duration: 42,
        waveform: [1, 2, 3],
        media: [{ id: 'm3', url: 'https://cdn/c.m4a', duration: 42 }],
      },
    ]).contentBlocks;

    expect(block.id).toBe('b3');
    expect(block.type).toBe('audio');
    expect(block.duration).toBe(42);
    expect(block.waveform).toEqual([1, 2, 3]);
    expect(block.media[0]).toMatchObject({ id: 'm3', serverUrl: 'https://cdn/c.m4a', duration: 42 });
  });
});

describe('adaptBlock is still a whitelist', () => {
  // The two new fields are additions to the list, not the end of it. Anything the Hub adds
  // later has to be mapped deliberately, the way these two were.
  it('drops block fields outside its list', () => {
    const [block] = entryWith([
      {
        id: 'b1',
        type: 'text',
        content: 'note',
        location: BUS_STOP,
        capturedAt: '2026-11-01T14:41:07.120Z',
        createdBy: 'u9',
        internalNote: 'server only',
      },
    ]).contentBlocks;

    expect(block).not.toHaveProperty('createdBy');
    expect(block).not.toHaveProperty('internalNote');
    expect(Object.keys(block).sort()).toEqual(
      ['capturedAt', 'content', 'duration', 'id', 'location', 'media', 'type', 'waveform'].sort()
    );
  });

  it('drops media fields outside its list', () => {
    const [block] = entryWith([
      {
        id: 'b2',
        type: 'photos',
        media: [
          {
            id: 'm1',
            url: 'https://cdn/a.jpg',
            location: BUS_STOP,
            capturedAt: '2026-11-01T14:57:02.004Z',
            unresolved: false,
            storageKey: 'server only',
          },
        ],
      },
    ]).contentBlocks;

    expect(block.media[0]).not.toHaveProperty('storageKey');
    expect(block.media[0]).not.toHaveProperty('unresolved');
    expect(Object.keys(block.media[0]).sort()).toEqual(
      [
        'capturedAt',
        'duration',
        'height',
        'id',
        'location',
        'serverUrl',
        'thumbnailUrl',
        'width',
      ].sort()
    );
  });
});

describe('adaptEntry sets serverUpdatedAt from the server\'s updatedAt', () => {
  it('keeps the server\'s updatedAt verbatim, so every device judges a capture moment alike', () => {
    // Verbatim, and the same shape the own-memory path stores in `server_updated_at`: the
    // ordering rule is normative for every client, so the two routes must feed it one value.
    const entry = entryWith([], { updatedAt: '2026-11-01T15:10:00.000Z' });

    expect(entry.serverUpdatedAt).toBe('2026-11-01T15:10:00.000Z');
  });

  it('leaves serverUpdatedAt undefined when the server sends no updatedAt, never now', () => {
    const entry = entryWith([]);

    expect(entry.serverUpdatedAt).toBeUndefined();
    // Said twice on purpose. `Date.now()` is the tempting fallback and the one that breaks
    // SC-007: it would make the threshold a fact about when this phone looked, so the same
    // memory would order differently on two phones. A number here -- any number -- is wrong.
    expect(typeof entry.serverUpdatedAt).not.toBe('number');
  });

  it('still maps updatedAt itself to a millisecond timestamp, and null when absent', () => {
    expect(entryWith([], { updatedAt: '2026-11-01T15:10:00.000Z' }).updatedAt).toBe(
      new Date('2026-11-01T15:10:00.000Z').getTime()
    );
    expect(entryWith([]).updatedAt).toBeNull();
  });
});

// 032 T041 -- a friend's profile now arrives with only id, name and photo (FR-027, SC-007, US7).
describe('adaptFriend with sections withheld (032 T041)', () => {
  const { adaptFriend } = require('../SocialService');
  const link = { id: 'link1', friend: { id: 'u1', firstName: 'Manal', lastName: 'Ahmad' } };

  it('gives no location, birthday, education or work for a profile of id, name and photo only', () => {
    const card = adaptFriend(link, { id: 'u1', firstName: 'Manal', lastName: 'Ahmad', avatarUrl: 'm.png' });
    expect(card).toEqual({
      id: 'u1', name: 'Manal Ahmad', avatar: 'm.png',
      location: null, birthday: null, education: null, work: null,
    });
  });

  it('turns an object location into "City, Country"', () => {
    const card = adaptFriend(link, { location: { city: 'Amman', country: 'Jordan' } });
    expect(card.location).toBe('Amman, Jordan');
  });

  it('turns an object location with one part into just that part, and an empty one into null', () => {
    expect(adaptFriend(link, { location: { city: 'Amman' } }).location).toBe('Amman');
    expect(adaptFriend(link, { location: {} }).location).toBeNull();
    expect(adaptFriend(link, { location: '   ' }).location).toBeNull();
  });

  it('keeps a string location as it is', () => {
    expect(adaptFriend(link, { location: 'Amman, Jordan' }).location).toBe('Amman, Jordan');
  });
});

// 038 T004 -- getPersonProfile, the Profile screen's read (FR-016, FR-018, FR-025, research R5/R6).
//
// Unlike getUserProfile (null on any failure, used only to hydrate Friends cards), this reports
// *why* a profile could not be read, so the screen can show the right message. It fails closed
// (R6, "Sharing fails closed"): anything that is not a clean 200 answers cannotCheck, never a
// guessed or partial profile.
describe('getPersonProfile', () => {
  const token = 'test-token';
  const userId = 'user_salma';

  function respondWith(status, payload = {}) {
    global.fetch = jest.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      json: async () => payload,
    });
  }

  function throwOnFetch() {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('200 -> ok, with name and avatar always present', async () => {
    respondWith(200, {
      id: 'user_salma',
      email: 'salma@example.com',
      firstName: 'Salma',
      lastName: 'Nasser',
      avatarUrl: 'https://img.test/salma.jpg',
    });

    const result = await getPersonProfile(token, userId);

    expect(result.status).toBe('ok');
    expect(result.profile.id).toBe('user_salma');
    expect(result.profile.name).toBe('Salma Nasser');
    expect(result.profile.avatarUrl).toBe('https://img.test/salma.jpg');
  });

  it('200 -> never carries email, whatever the server sends (FR-016)', async () => {
    respondWith(200, {
      id: 'user_salma',
      email: 'salma@example.com',
      firstName: 'Salma',
      lastName: 'Nasser',
    });

    const { profile } = await getPersonProfile(token, userId);

    expect(profile).not.toHaveProperty('email');
  });

  it('200 -> includes location, birthDate, education and employment when the server sends them', async () => {
    const location = { lat: 33.5, lng: 36.3, name: 'Damascus', address: null };
    const education = [{ institution: 'AUB', degree: 'BA' }];
    const employment = [{ company: 'Acme', title: 'Engineer', isCurrent: true }];
    respondWith(200, {
      id: 'user_salma',
      firstName: 'Salma',
      lastName: 'Nasser',
      location,
      birthDate: '1962-04-10T00:00:00.000Z',
      education,
      employment,
    });

    const { profile } = await getPersonProfile(token, userId);

    expect(profile.location).toEqual(location);
    expect(profile.birthDate).toBe('1962-04-10T00:00:00.000Z');
    expect(profile.education).toEqual(education);
    expect(profile.employment).toEqual(employment);
  });

  it('200 -> a section the server omits is an absent key, not null (FR-018)', async () => {
    respondWith(200, {
      id: 'user_salma',
      firstName: 'Salma',
      lastName: 'Nasser',
    });

    const { profile } = await getPersonProfile(token, userId);

    expect(profile).not.toHaveProperty('location');
    expect(profile).not.toHaveProperty('birthDate');
    expect(profile).not.toHaveProperty('education');
    expect(profile).not.toHaveProperty('employment');
  });

  it('200 -> an empty [] for education/employment is treated the same as absent', async () => {
    respondWith(200, {
      id: 'user_salma',
      firstName: 'Salma',
      lastName: 'Nasser',
      education: [],
      employment: [],
    });

    const { profile } = await getPersonProfile(token, userId);

    expect(profile).not.toHaveProperty('education');
    expect(profile).not.toHaveProperty('employment');
  });

  it('200 -> a null location is an absent key, not null', async () => {
    respondWith(200, {
      id: 'user_salma',
      firstName: 'Salma',
      lastName: 'Nasser',
      location: null,
    });

    const { profile } = await getPersonProfile(token, userId);

    expect(profile).not.toHaveProperty('location');
  });

  it('403 -> notAllowed', async () => {
    respondWith(403, { reason: 'not_connected' });

    expect(await getPersonProfile(token, userId)).toEqual({ status: 'notAllowed' });
  });

  it('404 -> notFound', async () => {
    respondWith(404);

    expect(await getPersonProfile(token, userId)).toEqual({ status: 'notFound' });
  });

  it('503 -> cannotCheck', async () => {
    respondWith(503, { reason: 'could_not_check' });

    expect(await getPersonProfile(token, userId)).toEqual({ status: 'cannotCheck' });
  });

  it('any other non-ok status -> cannotCheck', async () => {
    respondWith(500);

    expect(await getPersonProfile(token, userId)).toEqual({ status: 'cannotCheck' });
  });

  it('a thrown fetch (offline) -> cannotCheck', async () => {
    throwOnFetch();

    expect(await getPersonProfile(token, userId)).toEqual({ status: 'cannotCheck' });
  });

  it('requests GET users/{id}, escaping the id', async () => {
    respondWith(200, { id: 'a b', firstName: 'A' });

    await getPersonProfile(token, 'a b');

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain('users/a%20b');
    expect(options?.method ?? 'GET').toBe('GET');
  });
});

describe('048 T026: adaptEntry carries readOnly', () => {
  it.each([[true, true], [false, false], [undefined, false]])('readOnly %s -> %s', (given, want) => {
    const adapted = entryWith([], given === undefined ? {} : { readOnly: given });
    expect(adapted.readOnly).toBe(want);
  });
});

describe('110 T002: adaptEntry keeps sharedWith and time', () => {
  it('keeps an array sharedWith', () => {
    expect(entryWith([], { sharedWith: ['u2', 'u3'] }).sharedWith).toEqual(['u2', 'u3']);
  });

  it.each([['u2'], [{ 0: 'u2' }], [null], [undefined]])('ignores a non-array sharedWith (%p)', (given) => {
    const adapted = entryWith([], { sharedWith: given });
    expect('sharedWith' in adapted).toBe(false);
  });

  it('reads timeOfDay "16:10" as time {hour: 16, minute: 10}', () => {
    expect(entryWith([], { timeOfDay: '16:10' }).time).toEqual({ hour: 16, minute: 10 });
  });

  it.each([[undefined], [null], ['4pm'], [1610]])('has no time key for timeOfDay %p', (given) => {
    const adapted = entryWith([], given === undefined ? {} : { timeOfDay: given });
    expect('time' in adapted).toBe(false);
  });

  it('leaves every existing field unchanged', () => {
    const plain = entryWith([]);
    const extended = entryWith([], { sharedWith: ['u2'], timeOfDay: '09:05' });
    const { sharedWith, time, ...rest } = extended;
    expect(rest).toEqual(plain);
  });
});
