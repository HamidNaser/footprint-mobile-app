/**
 * 073: resolving a saved `backgroundId` to a picture. The rules themselves (the catalogue, the
 * retired-id alias, built-in vs uploaded/made, every fallback) are T010's and are covered end to
 * end through the component that draws them, `JournalBackground.test.js`; this file covers only
 * what T013 added when the logic was lifted out of that component so the Journal look screen's
 * Background picker could share it -- the picker-facing functions, which nothing drew before.
 *
 * Why they matter: the picker has to offer ids the Journal will then resolve, and switching
 * journal type has to keep a chosen picture rather than leave a saved pair the web cannot
 * resolve (an `events` journal pointing at a `classic-2` background).
 */

jest.mock('../../../api/JournalBackgroundsApi', () => ({
  listUploadedBackgrounds: jest.fn(async () => []),
  listKeptJournalDesigns: jest.fn(async () => []),
}));

import { listUploadedBackgrounds, listKeptJournalDesigns } from '../../../api/JournalBackgroundsApi';
import {
  BUILT_IN_BACKGROUNDS,
  JOURNAL_TYPES,
  builtInBackgroundsFor,
  builtInIdForType,
  listCustomBackgrounds,
  resolveBackgroundForType,
  resolveCustomBackground,
} from '../journalBackgrounds';

beforeEach(() => {
  jest.clearAllMocks();
  listUploadedBackgrounds.mockResolvedValue([]);
  listKeptJournalDesigns.mockResolvedValue([]);
});

describe('JOURNAL_TYPES', () => {
  it('is Events then Classic, the two the web offers, in its own order', () => {
    expect(JOURNAL_TYPES.map((t) => t.id)).toEqual(['events', 'classic']);
  });
});

describe('builtInBackgroundsFor', () => {
  it('offers today\'s whole catalogue, in order, under that type\'s id prefix', () => {
    const offered = builtInBackgroundsFor('classic');

    expect(offered).toHaveLength(BUILT_IN_BACKGROUNDS.length);
    expect(offered[0]).toEqual(expect.objectContaining({ id: 'classic-1', name: 'Blue Leaves' }));
    expect(offered[4]).toEqual(expect.objectContaining({ id: 'classic-5', name: 'Space' }));
    expect(offered[offered.length - 1].id).toBe(`classic-${BUILT_IN_BACKGROUNDS.length}`);
  });

  it('gives each one a picture address on the web\'s own static site', () => {
    expect(builtInBackgroundsFor('events')[1].uri).toMatch(/\/Fantasy-r4\.png$/);
  });

  it('is the same pictures under either prefix -- position names the picture, not the prefix', () => {
    expect(builtInBackgroundsFor('events').map((b) => b.name))
      .toEqual(builtInBackgroundsFor('classic').map((b) => b.name));
  });

  it('offers no retired position, so nothing that is only ever aliased can be chosen afresh', () => {
    // 21 and 22 resolve (to 6 and 19) for an account that still holds them, but the catalogue
    // itself stops at its own length -- offering them would let somebody newly choose an id the
    // web has retired.
    expect(builtInBackgroundsFor('classic').some((b) => b.id === 'classic-21')).toBe(false);
  });

  it('falls back to the first type for a type it does not know, rather than an empty row', () => {
    expect(builtInBackgroundsFor('modern')[0].id).toBe('events-1');
    expect(builtInBackgroundsFor(null)[0].id).toBe('events-1');
  });
});

describe('builtInIdForType', () => {
  it('keeps the position and changes the type', () => {
    expect(builtInIdForType('classic-2', 'events')).toBe('events-2');
    expect(builtInIdForType('events-20', 'classic')).toBe('classic-20');
  });

  it('leaves an upload or a made journal alone -- neither belongs to a type', () => {
    expect(builtInIdForType('bg-77', 'events')).toBeNull();
    expect(builtInIdForType(null, 'events')).toBeNull();
  });

  it('leaves a position outside today\'s catalogue alone, retired or unknown', () => {
    expect(builtInIdForType('classic-21', 'events')).toBeNull();
    expect(builtInIdForType('classic-9999', 'events')).toBeNull();
  });

  it('refuses a type that has no catalogue at all', () => {
    expect(builtInIdForType('classic-2', 'modern')).toBeNull();
  });
});

// 073 T013 fix round 1 (I2). The first draft repaired a mismatched saved pair by keeping the
// POSITION under the new prefix -- which is not what the website does, so pressing Save on the
// phone would have changed the picture the website draws. These cases are each read off
// `foot-print-web`'s own `resolveBackground` (`src/context/JournalContext.jsx`,
// `origin/release/1.0`), which is the behaviour being mirrored.
describe('resolveBackgroundForType', () => {
  it('keeps an id that is one of this type\'s own built-ins', () => {
    expect(resolveBackgroundForType('classic-2', 'classic')).toBe('classic-2');
    expect(resolveBackgroundForType('events-20', 'events')).toBe('events-20');
  });

  it('keeps an upload or a made journal -- neither belongs to a type', () => {
    expect(resolveBackgroundForType('bg-77', 'events')).toBe('bg-77');
    expect(resolveBackgroundForType('made-3', 'classic')).toBe('made-3');
  });

  it('sends another type\'s id to THIS type\'s first background, as the web does', () => {
    // The web: builtIns.some(...) false, looksBuiltIn true, prefix !== type so no alias,
    // `return builtIns[0].id`. It is already drawing Blue Leaves for this pair -- NOT Fantasy.
    expect(resolveBackgroundForType('classic-2', 'events')).toBe('events-1');
    expect(resolveBackgroundForType('events-5', 'classic')).toBe('classic-1');
  });

  it('sends a dropped layout\'s id to the first background too, not to its position', () => {
    expect(resolveBackgroundForType('modern-5', 'events')).toBe('events-1');
    expect(resolveBackgroundForType('home-12', 'classic')).toBe('classic-1');
  });

  it('honours a retired position of the SAME type, and only of the same type', () => {
    // RETIRED_BACKGROUNDS = { 21: 6, 22: 19 } on both clients.
    expect(resolveBackgroundForType('classic-21', 'classic')).toBe('classic-6');
    expect(resolveBackgroundForType('events-22', 'events')).toBe('events-19');
    // The prefix does not match, so the web does not alias it either -- first background.
    expect(resolveBackgroundForType('classic-21', 'events')).toBe('events-1');
  });

  it('sends a position past the end of the catalogue to the first background', () => {
    expect(resolveBackgroundForType('classic-9999', 'classic')).toBe('classic-1');
  });

  it('reads a type it does not offer as the first type', () => {
    expect(resolveBackgroundForType('classic-2', 'modern')).toBe('events-1');
  });

  it('is null for no id at all, so the caller can choose its own starting point', () => {
    expect(resolveBackgroundForType(null, 'classic')).toBeNull();
    expect(resolveBackgroundForType('', 'classic')).toBeNull();
  });
});

describe('listCustomBackgrounds', () => {
  it('lists the uploads first, then the made journals', async () => {
    listUploadedBackgrounds.mockResolvedValue([{ id: 'bg-1', name: 'Hallway', url: 'https://cdn/h.jpg' }]);
    listKeptJournalDesigns.mockResolvedValue([
      { id: 'made-1', name: 'Summer 26', backgroundStatus: 'ready', backgroundUrl: 'https://cdn/s.jpg' },
    ]);

    expect(await listCustomBackgrounds()).toEqual([
      { id: 'bg-1', name: 'Hallway', uri: 'https://cdn/h.jpg' },
      { id: 'made-1', name: 'Summer 26', uri: 'https://cdn/s.jpg' },
    ]);
  });

  it('keeps a made journal whose picture is not ready, with its name and no picture', async () => {
    listKeptJournalDesigns.mockResolvedValue([
      { id: 'made-2', name: 'Still making', backgroundStatus: 'pending', backgroundUrl: null },
    ]);

    expect(await listCustomBackgrounds()).toEqual([{ id: 'made-2', name: 'Still making', uri: null }]);
  });

  it('one list failing never costs the other\'s entries', async () => {
    listUploadedBackgrounds.mockRejectedValue(new Error('No internet connection'));
    listKeptJournalDesigns.mockResolvedValue([
      { id: 'made-1', name: 'Summer 26', backgroundStatus: 'ready', backgroundUrl: 'https://cdn/s.jpg' },
    ]);

    expect(await listCustomBackgrounds()).toEqual([
      { id: 'made-1', name: 'Summer 26', uri: 'https://cdn/s.jpg' },
    ]);
  });

  it('shares one pair of requests between callers asking at the same moment', async () => {
    // The Journal look screen asks twice on one mount -- its picker wants the whole list, its
    // preview wants one id out of it. Four Hub calls where two will do is the thing being ruled
    // out; the two callers must still each get the whole answer.
    const [a, b] = await Promise.all([listCustomBackgrounds(), listCustomBackgrounds()]);

    expect(listUploadedBackgrounds).toHaveBeenCalledTimes(1);
    expect(listKeptJournalDesigns).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
  });

  it('is not a cache: a later call asks again, so a new upload is not missed', async () => {
    await listCustomBackgrounds();
    listUploadedBackgrounds.mockResolvedValue([{ id: 'bg-new', name: 'Just added', url: 'https://cdn/n.jpg' }]);

    expect(await listCustomBackgrounds()).toEqual([{ id: 'bg-new', name: 'Just added', uri: 'https://cdn/n.jpg' }]);
    expect(listUploadedBackgrounds).toHaveBeenCalledTimes(2);
  });

  it('both failing is an empty list, never a rejection', async () => {
    listUploadedBackgrounds.mockRejectedValue(new Error('offline'));
    listKeptJournalDesigns.mockRejectedValue(new Error('offline'));

    await expect(listCustomBackgrounds()).resolves.toEqual([]);
  });
});

describe('resolveCustomBackground', () => {
  it('prefers an upload over a made journal of the same id', async () => {
    listUploadedBackgrounds.mockResolvedValue([{ id: 'same', name: 'The upload', url: 'https://cdn/u.jpg' }]);
    listKeptJournalDesigns.mockResolvedValue([
      { id: 'same', name: 'The made one', backgroundStatus: 'ready', backgroundUrl: 'https://cdn/m.jpg' },
    ]);

    expect(await resolveCustomBackground('same')).toEqual({ url: 'https://cdn/u.jpg', name: 'The upload' });
  });

  it('is null for an id neither list has', async () => {
    expect(await resolveCustomBackground('nowhere')).toBeNull();
  });
});
