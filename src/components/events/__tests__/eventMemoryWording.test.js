/**
 * 070 T057 (constitution Principle I; FR-003, FR-010, FR-013, FR-014) -- every text event memories
 * add on the phone lives in `eventMemoryWording.js`, is quoted as the spec binds it, and states
 * facts only (names, dates, counts): no word about what a day meant or how anyone feels. Same
 * sweep and word list as `eventWording.test.js`, so one rule is enforced with one vocabulary.
 * Later screens add their texts to the same module, and this sweep covers them.
 */

import * as wording from '../eventMemoryWording';

const FORBIDDEN = [
  'celebration', 'party', 'wedding', 'funeral', 'special',
  'happy', 'sad', 'wonderful', 'memorable',
  'celebrat', 'birthday', 'anniversary', 'graduation', 'christmas', 'holiday',
  'reunion', 'joy', 'grief', 'tragic', 'beautiful', 'lovely', 'amazing',
  'unforgettable', 'precious',
  'sorry', 'unfortunately', 'excited', 'hope', 'love', 'enjoy', 'fun', 'great',
  'cherish', 'treasure', 'priceless', 'magical', 'best day',
];

const SAMPLE_ARGS = [
  [], [undefined], [null], [''], [{}], [0], [1], [2], [3], [5], [200],
  ['Rana'], [['Sami']], [['Cousins', 'Sami']],
];

const isPlainObject = (v) => Boolean(v) && typeof v === 'object'
  && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

function stringsFrom(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsFrom);
  if (typeof value === 'function') {
    return SAMPLE_ARGS.flatMap((args) => {
      let produced;
      try { produced = value(...args); } catch { return []; }
      return stringsFrom(produced);
    });
  }
  if (isPlainObject(value)) return Object.values(value).flatMap(stringsFrom);
  return [];
}

const EXPORTS = Object.entries(wording).filter(([name, value]) => name !== '__esModule' && value !== undefined);

describe('every text event memories add on the phone (Principle I)', () => {
  it('has texts to sweep at all', () => {
    expect(EXPORTS.length).toBeGreaterThan(0);
  });

  it('contains no forbidden occasion or feeling word', () => {
    EXPORTS.forEach(([name, value]) => {
      stringsFrom(value).forEach((text) => {
        FORBIDDEN.forEach((word) => {
          if (text.toLowerCase().includes(word)) {
            throw new Error(`export ${name} says "${text}", which contains the forbidden word "${word}"`);
          }
        });
      });
    });
  });

  it('every export is text, or makes text, and yields some', () => {
    EXPORTS.forEach(([name, value]) => {
      const shape = typeof value === 'string' || typeof value === 'function'
        || Array.isArray(value) || isPlainObject(value);
      if (!shape) throw new Error(`export ${name} cannot be swept`);
      if (!stringsFrom(value).some((t) => t.trim().length > 0)) throw new Error(`export ${name} produced no text`);
    });
  });

  it('every exported function tolerates every sample and answers a string', () => {
    EXPORTS.filter(([, value]) => typeof value === 'function').forEach(([name, fn]) => {
      SAMPLE_ARGS.forEach((args) => {
        let out;
        try { out = fn(...args); } catch { throw new Error(`export ${name} threw on ${JSON.stringify(args)}`); }
        if (typeof out !== 'string') throw new Error(`export ${name} did not answer a string`);
      });
    });
  });
});

describe('the lines, exactly as the spec binds them', () => {
  it('the block: its title, See all and + Add a memory', () => {
    expect(wording.MEMORIES_TITLE).toBe('Memories from this day');
    expect(wording.MEMORIES_SEE_ALL).toBe('See all');
    expect(wording.MEMORIES_ADD).toBe('+ Add a memory');
  });

  it('the count says "N memories" and "1 memory"', () => {
    expect(wording.memoriesCountText(7)).toBe('7 memories');
    expect(wording.memoriesCountText(2)).toBe('2 memories');
    expect(wording.memoriesCountText(1)).toBe('1 memory');
    expect(wording.memoriesCountText(0)).toBe('0 memories');
  });

  it('with none, the block says so in plain words', () => {
    expect(wording.MEMORIES_NONE_TEXT).toBe('No memories yet.');
  });

  it('a failed read says memories could not be loaded, and nothing else', () => {
    expect(wording.MEMORIES_LOAD_FAILED_TEXT).toBe('Memories could not be loaded.');
  });

  it('the buttons that act on one memory', () => {
    expect(wording.MEMORY_ADD_TO_EVENT).toBe('Add to this event');
    expect(wording.MEMORY_TAKE_OFF).toBe('Take off this event');
  });
});
