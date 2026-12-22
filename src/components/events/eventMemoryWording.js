/**
 * 070 -- every text event memories add on the phone. Facts only (constitution Principle I): names,
 * dates and counts, nothing about what a day meant or how anyone feels.
 * `__tests__/eventMemoryWording.test.js` sweeps every export. Later screens add their texts here.
 */

const count = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

// ---- The block on the event screen (FR-010, FR-014) ------------------------
export const MEMORIES_TITLE = 'Memories from this day';
export const MEMORIES_SEE_ALL = 'See all';
export const MEMORIES_ADD = '+ Add a memory';
export const MEMORIES_NONE_TEXT = 'No memories yet.';
export const MEMORIES_LOAD_FAILED_TEXT = 'Memories could not be loaded.';

/** "N memories", "1 memory". */
export const memoriesCountText = (n) => {
  const c = count(n);
  return `${c} ${c === 1 ? 'memory' : 'memories'}`;
};

// ---- Actions on one memory (FR-003, FR-013) --------------------------------
export const MEMORY_ADD_TO_EVENT = 'Add to this event';
export const MEMORY_TAKE_OFF = 'Take off this event';
