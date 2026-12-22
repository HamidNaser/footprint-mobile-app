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
export const MEMORY_TAKE_OFF_FAILED_TITLE = 'Not taken off';
export const MEMORY_TAKE_OFF_FAILED_TEXT = 'The memory is still on this event. Please try again.';

// ---- The "Add a memory" page (FR-001 to FR-003, FR-006, FR-008) ------------
export const ADD_PAGE_TITLE = 'Add a memory';
export const ADD_PLACEHOLDER = 'What do you remember?';
export const ADD_MEDIA_BUTTON = 'Photos, video or recording';
export const ADD_SAVED_HEADING = 'Or add ones you already saved that day';
export const ADD_WHO_CAN_SEE = 'Who can see it';
export const AUDIENCE_EVERYONE_INVITED = 'Everyone invited';
export const AUDIENCE_ONLY_ME = 'Only me';
export const AUDIENCE_CHOOSE_PEOPLE = 'Choose people';
export const ADD_FAILED_TEXT = 'Not added. Your words are still here.';
export const ADD_SEALED_TEXT = 'That memory cannot be kept with an event.';
export const ADD_SAVED_LOAD_FAILED_TEXT = 'Saved memories could not be loaded.';
export const ADD_PREVIEW_FAILED_TEXT = 'Who would newly see it could not be checked.';

/** "3 more people will see it", "1 more person will see it". */
export const moreWillSeeText = (n) => {
  const c = count(n);
  return `${c} more ${c === 1 ? 'person' : 'people'} will see it`;
};
export const ADD_RECORD_BUTTON = 'Record a voice note';
export const ADD_VOICE_LABEL = 'Voice recording';
export const ADD_FAILED_SHORT_TEXT = 'Not added.';
export const ADD_NOT_A_GUEST_TEXT = 'Someone you chose is no longer on the guest list.';
export const ADD_GUESTS_UNAVAILABLE_TEXT = 'Could not check the guest list. Nothing was shared.';

// ---- The "Memories from this day" page (FR-011, FR-012) --------------------
export const MEMORIES_PAGE_TITLE = 'Memories from this day';
export const MEMORIES_PAGE_LOAD_MORE_FAILED_TEXT = 'More memories could not be loaded.';
/** The author's small line: who sees this memory through the event. */
export const EVENT_AUDIENCE_LINES = {
  everyone_invited: 'Everyone invited',
  only_me: 'Only me',
  chosen: 'Chosen people',
};
