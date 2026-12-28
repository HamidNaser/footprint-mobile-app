/**
 * 098 T028 (FR-014, constitution Principle I "Ask, Don't Assert"): the trip-locations feature's
 * own user-facing strings, in one place -- the same job `timelineWording.js` does for the
 * Timeline tab and `homeScreenWording.js` does for Home.
 *
 * <p>
 * <b>This is a minimal stub, not the finished file.</b> Task 14 (T028) adds only the guess
 * row's own handful of strings -- the ones `LocationGuessRow.js` already introduced (Task 13)
 * plus the three icons' accessibility labels, which count as visible text for FR-014 just as
 * much as an on-screen label does. Task 15 (T032) is the one that builds out the rest of this
 * feature's wording here and runs the forbidden-occasion-word sweep test against the complete
 * file -- so nothing here should be reshaped or renamed without checking that task's own work
 * first; adding more exports is safe, removing or renaming these five is not.
 * </p>
 *
 * <h3>Adding one</h3>
 *
 * <ol>
 *   <li>Export a `const` string, or a function returning one.</li>
 *   <li>State a fact -- a place, a date, a count -- and say nothing about what it meant
 *   ("wedding", "funeral", "celebration", ...).</li>
 * </ol>
 */

// `LocationGuessRow`'s own label ("<place> · guess") and its one line of explanation
// (FR-007, FR-010).
export const LOCATION_GUESS_WORD = 'guess';
export const LOCATION_GUESS_ONLY_YOU_TEXT = 'Only you can see this guess';

// The three icons directly on the guess row (FR-007/FR-008/FR-009) -- no menu, no pop-up, so
// each icon's own accessibility label is the only word that describes what it does, and FR-014
// covers it the same way it covers an on-screen label.
export const LOCATION_GUESS_CONFIRM_LABEL = 'Confirm place';
export const LOCATION_GUESS_CHANGE_LABEL = 'Change place';
export const LOCATION_GUESS_REMOVE_LABEL = 'Remove place';

// 098 T030 (FR-011, FR-017): `TripRow`'s own legs toggle and each leg's own line -- "the way" is
// the spec's own word for this (`specs/098-trip-locations-phone/spec.md`'s primary story: "can
// be opened to show the way: on the way, in Chicago, on the way back"), so the toggle control
// reuses it rather than the contract's internal term "legs".
export const TIMELINE_TRIP_SHOW_WAY_TEXT = 'Show the way';
export const TIMELINE_TRIP_HIDE_WAY_TEXT = 'Hide the way';
export const TIMELINE_TRIP_LEG_WAY_THERE_TEXT = 'On the way';
export const TIMELINE_TRIP_LEG_WAY_BACK_TEXT = 'On the way back';
