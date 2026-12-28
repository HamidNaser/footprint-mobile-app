/**
 * 086 T008: the New Home's fixed words, each as spec.md states it (facts only, constitution I).
 * Words that belong to parts reused unchanged (`HomeEventLine`, Suggestions, To write's shared
 * list) stay with those parts.
 */

/** FR-010 */
export const HOME_COMING_UP = 'Coming up';
export const HOME_ALL_EVENTS = 'All events';

/** FR-006, FR-012, FR-036 */
export const HOME_OLDER_ERROR = "Couldn't load older memories";
export const HOME_EVENTS_ERROR = "Couldn't load events";
export const HOME_PEOPLE_ERROR = "Couldn't load your family and friends";
export const HOME_TRY_AGAIN = 'Try again';
/**
 * FR-033 item 10 ("the list's own load errors"): the first load of the list failing. Not worded
 * in spec.md; Classic's "Couldn't load the calendar" in the same shape (T009 assumption).
 */
export const HOME_MEMORIES_ERROR = "Couldn't load memories";

/** FR-035 */
export const HOME_NOTHING_FROM_CHOSEN = 'Nothing from the people you chose';

/** FR-021, FR-044: a tag's accessible name (not worded in spec.md; T015 assumption). */
export const homeRemoveTag = (label) => `Remove ${label}`;

/** FR-002: the round button's accessible name. */
export const HOME_FILTER = 'Filter';

/** FR-044: the dimmed area's accessible name (not worded in spec.md; T013 assumption). */
export const HOME_CLOSE_PANEL = 'Close';

/** FR-015 */
export const HOME_FILTER_TITLE = 'Show memories from';
export const HOME_FILTER_OPTIONS = Object.freeze({
  everyone: 'Everyone',
  family: 'Family',
  friends: 'Friends',
  favorites: 'Favorites',
});
export const homeChosenCount = (count) => `${count} chosen`;

/** FR-017 to FR-019 */
export const HOME_CHOOSE_PEOPLE = 'Choose people';
export const HOME_CLEAR = 'Clear';
export const HOME_PEOPLE_LIMIT = 'Up to 50 people';
/**
 * FR-036: "Choose people an error with Try again". Not worded in spec.md; the app's own words for
 * a people list that failed to load (`PICKER_LOAD_FAILED_TEXT` in components/people/PeoplePicker.js;
 * T014 assumption), with HOME_TRY_AGAIN as its button.
 */
export const HOME_CHOOSE_PEOPLE_ERROR = "We couldn't load your people just now. Try again.";
/** FR-044: Choose people's back arrow (the frame header's name for the same arrow). */
export const HOME_BACK = 'Back';
export const homeFaceLabel = (name, chosen) => `${name}, ${chosen ? 'chosen' : 'not chosen'}`;
export const homeShowButton = (count) => {
  if (!count) return 'Show everyone';
  return count === 1 ? 'Show 1 person' : `Show ${count} people`;
};

/** FR-024 */
export const HOME_TO_WRITE_INTRO = 'Tap a memory to write its story.';

/** FR-002: the three tabs, in order (For You first). */
export const HOME_TABS = Object.freeze([
  Object.freeze({ id: 'foryou', label: 'For You' }),
  Object.freeze({ id: 'suggestions', label: 'Suggestions' }),
  Object.freeze({ id: 'towrite', label: 'To write' }),
]);
