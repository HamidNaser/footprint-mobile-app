/**
 * 098 T032 (FR-014, constitution Principle I "Ask, Don't Assert"): the trip-locations feature's
 * own user-facing strings, in one place -- the same job `timelineWording.js` does for the
 * Timeline tab and `homeScreenWording.js` does for Home. `__tests__/tripLocationWording.test.js`
 * sweeps every export here for a forbidden occasion or feeling word, modelled directly on
 * `src/components/events/eventWording.js` and its own test (T002).
 *
 * <p>
 * <b>Every new string this feature introduced lives here, bar one.</b> The guess row's words
 * (Task 14/T028 -- `LOCATION_GUESS_WORD`/`LOCATION_GUESS_ONLY_YOU_TEXT` and the three icons'
 * accessibility labels, which count as visible text for FR-014 just as much as an on-screen
 * label does), the leg words and the legs-toggle control (Task 15/T030 -- "on the way"/"on the
 * way back"/"Show the way"/"Hide the way"), and the Settings row's title and two subtitles
 * (Task 9/T016 -- moved here from `SettingsScreen.js`'s own local constants, per that task's own
 * self-review note) are all named exports below, swept the same as everything else.
 * </p>
 * <p>
 * <b>The one exception: `LOCATION_PERMISSION_PURPOSE_TEXT`.</b> Task 10/T017's purpose string
 * lives in `app.json` (`NSLocationWhenInUseUsageDescription`/
 * `NSLocationAlwaysAndWhenInUseUsageDescription`), a JSON file this test cannot import. The
 * constant below is a literal copy, kept here so a human reviewer sees it was considered and so
 * it still gets the mechanical forbidden-word sweep -- but the sweep only checks *this copy*; it
 * cannot confirm the copy still matches `app.json` itself. That correspondence is checked by
 * inspection (and by `src/__tests__/appConfig.location.test.js`, which asserts `app.json`'s own
 * value independently), not by this file's test.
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

// 098-Q1 (answered B, 2026-12-29: "build both as pictured"): the opened trip's per-stop days and
// entry count, and the footnote about the entries at home, as `phone-v3-trip.png` draws them --
// worded the same as the website's own (099, `timelineWording.js` there). Dates arrive already
// formatted by `TripRow.js`; these only put them into words.

/** A stop's day, "3 Mar", or its first and last, "4 Mar – 6 Mar". */
export function timelineTripLegDatesText(fromText, toText) {
  const from = typeof fromText === 'string' ? fromText.trim() : '';
  const to = typeof toText === 'string' ? toText.trim() : '';
  if (!from) return to;
  if (!to || to === from) return from;
  return `${from} – ${to}`;
}

/** How many entries a stop holds; empty for none (a viewer who may see none of them). */
export function timelineTripLegEntriesText(count) {
  if (!Number.isInteger(count) || count <= 0) return '';
  return count === 1 ? '1 entry' : `${count} entries`;
}

/** The note under an opened trip: the entries at home before and after are left out on purpose. */
export function timelineTripHomeNoteText(datesText) {
  const dates = typeof datesText === 'string' ? datesText.trim() : '';
  return dates
    ? `Entries at home before and after (${dates}) are not part of the trip.`
    : 'Entries at home before and after are not part of the trip.';
}

// 098-Q1 (answered B): where a guess came from, as `phone-v3-guess.png` says it. The server sends
// only `fromEntryId` and `minutesApart` -- no direction and no time of day -- so this says what is
// known, in the website's own words, rather than the picture's "at 10:20 am (... earlier)".

/** "about 1 h 20 min" / "about 12 min" / "about 2 h"; empty without a usable number. */
function aboutMinutes(minutesApart) {
  if (typeof minutesApart !== 'number' || !Number.isFinite(minutesApart) || minutesApart < 0) return '';
  const total = Math.round(minutesApart);
  if (total < 60) return `about ${Math.max(total, 1)} min`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return minutes ? `about ${hours} h ${minutes} min` : `about ${hours} h`;
}

/** The guess row's line saying where the guess came from. */
export function locationGuessSourceText(minutesApart) {
  const about = aboutMinutes(minutesApart);
  return about
    ? `Placed from another of your entries, written ${about} apart.`
    : 'Placed from another of your entries.';
}

// 098 T032 (FR-006, Task 9/T016): the Settings row "Save where you are with each entry" --
// moved here from `SettingsScreen.js`'s own local constants (098 T013/T016), per that task's
// own self-review note, now that this module exists.
export const LOCATION_CAPTURE_TITLE = 'Save where you are with each entry';
export const LOCATION_CAPTURE_SUBTITLE = 'Many features, like your trips and your Timeline, work best with it.';

// FR-003 / Acceptance Scenario 4: shown instead of the line above once the phone's own
// permission has already been refused. The row never asks the system box again from here --
// `LocationAskState.askOnce()` is itself the once-ever gate (098 Task 3), so this message is
// purely informational.
export const LOCATION_CAPTURE_BLOCKED_SUBTITLE =
  "Location is blocked on this phone. Entries save with no place. To allow it, open this phone's own Settings and turn Location on for FootPrint.";

// 098 T032 (FR-001, Task 10/T017): a literal copy of `app.json`'s iOS location-purpose text
// (`NSLocationWhenInUseUsageDescription`/`NSLocationAlwaysAndWhenInUseUsageDescription`). See
// this file's own header for why a copy, not an import, and what it does and does not prove.
export const LOCATION_PERMISSION_PURPOSE_TEXT = 'Save where you are with each entry. Many '
  + 'features, like your trips and your Timeline, work best with it. You choose who sees it. '
  + 'FootPrint also uses your location to check whether a local privacy rule applies, and does '
  + 'not keep it for that check.';
