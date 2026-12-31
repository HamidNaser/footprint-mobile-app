/**
 * 084 T005: `coverAccent(look, {uploads, made})` mirrors the website's `resolveShownBackground` +
 * `getAccentColor`. One test (or table) per row of data-model.md's `coverAccent` table.
 * Built-in accents are the website's `JOURNALS` list in catalogue order; the colours come from
 * running the website's `lookColours` (see lookColours.test.js).
 */
import { resolveBackgroundForType, BUILT_IN_BACKGROUNDS } from '../../components/journal/journalBackgrounds';
import { BUILT_IN_ACCENTS, coverAccent, coverColourFor, FALLBACK_ACCENT, FALLBACK_COVER_COLOUR } from '../coverColour';

const FIRST = '#0066ad'; // events-1 / classic-1 : Blue Leaves

describe('BUILT_IN_ACCENTS', () => {
  it('has the website\'s twenty, in catalogue order, one per built-in background', () => {
    expect(BUILT_IN_ACCENTS).toHaveLength(20);
    expect(BUILT_IN_ACCENTS).toHaveLength(BUILT_IN_BACKGROUNDS.length);
    expect(BUILT_IN_ACCENTS).toEqual([
      '#0066ad', '#6a2c09', '#98582c', '#b97c46', '#1f4ba0', '#8b2008', '#a93b05', '#94210a', '#005cb1', '#0945aa',
      '#7a510f', '#a67103', '#074b7c', '#7b350e', '#792c10', '#642103', '#014bac', '#20397d', '#053350', '#831917',
    ]);
  });

  it('is frozen', () => {
    expect(Object.isFrozen(BUILT_IN_ACCENTS)).toBe(true);
  });
});

describe('coverAccent', () => {
  const lists = { uploads: [], made: [] };

  describe('type or id missing: accent of events-1', () => {
    it.each([
      [{ journalType: null, backgroundId: null }],
      [{ journalType: 'events', backgroundId: null }],
      [{ journalType: null, backgroundId: 'events-4' }],
      [{}],
      [null],
      [undefined],
    ])('%j', (look) => {
      expect(coverAccent(look, lists)).toBe(FIRST);
    });

    it('needs no list at all', () => {
      expect(coverAccent({}, { uploads: null, made: null })).toBe(FIRST);
      expect(coverAccent({})).toBe(FIRST);
    });
  });

  describe('type not events/classic: treated as events', () => {
    it('an unknown type with an events id uses that position', () => {
      expect(coverAccent({ journalType: 'fancy', backgroundId: 'events-4' }, lists)).toBe('#b97c46');
    });
    it('a retired layout type with its own prefix gives events-1', () => {
      expect(coverAccent({ journalType: 'modern', backgroundId: 'modern-5' }, lists)).toBe(FIRST);
    });
  });

  describe('built-in-shaped id: resolveBackgroundForType then BUILT_IN_ACCENTS[n-1]', () => {
    it.each(BUILT_IN_ACCENTS.map((accent, i) => [i + 1, accent]))('events-%i and classic-%i', (n, accent) => {
      expect(coverAccent({ journalType: 'events', backgroundId: `events-${n}` }, lists)).toBe(accent);
      expect(coverAccent({ journalType: 'classic', backgroundId: `classic-${n}` }, lists)).toBe(accent);
    });

    it('needs no list request (lists not loaded still answers)', () => {
      expect(coverAccent({ journalType: 'events', backgroundId: 'events-2' }, { uploads: null, made: null })).toBe('#6a2c09');
    });

    it.each([
      // retired 21 -> 6, 22 -> 19 (same type only)
      ['classic', 'classic-21', 'classic-6', '#8b2008'],
      ['classic', 'classic-22', 'classic-19', '#053350'],
      ['events', 'events-21', 'events-6', '#8b2008'],
      // another type's id and retired ids of another type: the type's first
      ['events', 'classic-21', 'events-1', FIRST],
      ['classic', 'events-3', 'classic-1', FIRST],
      ['classic', 'modern-5', 'classic-1', FIRST],
      ['events', 'home-5', 'events-1', FIRST],
      // past the end
      ['events', 'events-23', 'events-1', FIRST],
      ['events', 'events-0', 'events-1', FIRST],
    ])('%s with %s resolves to %s', (type, id, resolved, accent) => {
      expect(resolveBackgroundForType(id, type)).toBe(resolved);
      expect(coverAccent({ journalType: type, backgroundId: id }, lists)).toBe(accent);
    });
  });

  describe('made-... id', () => {
    const look = { journalType: 'events', backgroundId: 'made-abc' };

    it('found as made-<m.id>: its coverColour', () => {
      expect(coverAccent(look, { uploads: [], made: [{ id: 'abc', coverColour: '#123456' }] })).toBe('#123456');
    });

    it('found when the list already carries the prefix', () => {
      expect(coverAccent(look, { uploads: [], made: [{ id: 'made-abc', coverColour: '#654321' }] })).toBe('#654321');
    });

    it('found with no colour: #2B7DE9', () => {
      expect(coverAccent(look, { uploads: [], made: [{ id: 'abc' }] })).toBe(FALLBACK_ACCENT);
      expect(coverAccent(look, { uploads: [], made: [{ id: 'abc', coverColour: null }] })).toBe('#2B7DE9');
    });

    it('works whatever the journal type is (a made journal belongs to no type)', () => {
      expect(coverAccent({ journalType: 'classic', backgroundId: 'made-abc' }, { made: [{ id: 'abc', coverColour: '#123456' }] })).toBe('#123456');
    });

    it('not found, made list loaded: accent of <type>-1', () => {
      expect(coverAccent(look, { uploads: [], made: [{ id: 'other', coverColour: '#123456' }] })).toBe(FIRST);
      expect(coverAccent(look, { uploads: null, made: [] })).toBe(FIRST);
    });

    it('not found, made list not loaded: null (an upload list alone does not decide it)', () => {
      expect(coverAccent(look, { uploads: [], made: null })).toBeNull();
      expect(coverAccent(look, {})).toBeNull();
    });

    it('is not found among uploads', () => {
      expect(coverAccent(look, { uploads: [{ id: 'made-abc', category: 'events', accentColor: '#111111' }], made: [] })).toBe(FIRST);
    });
  });

  describe('other id (an upload)', () => {
    const look = { journalType: 'events', backgroundId: 'up-1' };

    it('found with category equal to the type: its accentColor', () => {
      expect(coverAccent(look, { uploads: [{ id: 'up-1', category: 'events', accentColor: '#abcdef' }], made: [] })).toBe('#abcdef');
    });

    it('found with no accentColor: #2B7DE9', () => {
      expect(coverAccent(look, { uploads: [{ id: 'up-1', category: 'events' }], made: [] })).toBe(FALLBACK_ACCENT);
    });

    it('an upload of the other type does not count: accent of <type>-1 once the list is loaded', () => {
      expect(coverAccent(look, { uploads: [{ id: 'up-1', category: 'classic', accentColor: '#abcdef' }], made: [] })).toBe(FIRST);
      expect(coverAccent({ journalType: 'classic', backgroundId: 'up-1' }, { uploads: [{ id: 'up-1', category: 'events', accentColor: '#abcdef' }] })).toBe(FIRST);
    });

    it('not found, uploads loaded: accent of <type>-1', () => {
      expect(coverAccent(look, { uploads: [], made: null })).toBe(FIRST);
    });

    it('not found, uploads not loaded: null', () => {
      expect(coverAccent(look, { uploads: null, made: [] })).toBeNull();
      expect(coverAccent(look, {})).toBeNull();
    });

    it('an upload under an unknown type is judged as events', () => {
      expect(coverAccent({ journalType: 'fancy', backgroundId: 'up-1' }, { uploads: [{ id: 'up-1', category: 'events', accentColor: '#abcdef' }] })).toBe('#abcdef');
    });
  });
});

describe('coverColourFor (accent -> the colour the frame uses)', () => {
  it('is lookColours(accent).button', () => {
    expect(coverColourFor({ journalType: 'events', backgroundId: 'events-12' }, {})).toBe('#9f6c03');
    expect(coverColourFor({ journalType: 'events', backgroundId: 'events-1' }, {})).toBe('#0066ad');
    expect(coverColourFor({ journalType: 'events', backgroundId: 'made-a' }, { made: [{ id: 'a' }] })).toBe('#2874d9');
  });

  it('is null when the accent is unknown', () => {
    expect(coverColourFor({ journalType: 'events', backgroundId: 'made-a' }, { made: null })).toBeNull();
  });

  it('FALLBACK_COVER_COLOUR is the website\'s default button colour', () => {
    expect(FALLBACK_COVER_COLOUR).toBe('#2874d9');
  });
});
