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

import { monthName } from '../../utils/periodDate';
import { hour12Of, isPmHour } from '../../utils/timeOfDay';

// `LocationGuessRow`'s own label ("<place> · guess") and its one line of explanation
// (FR-007, FR-010).
export const LOCATION_GUESS_WORD = 'guess';
export const LOCATION_GUESS_ONLY_YOU_TEXT = 'Only you see this. Others see the note with no place.';

/** "Placed from your entry at 10:20 am (about 1 h 20 min earlier)." -- `source` is what
 * `journal/locationGuessSource.js` returns; the bracket is left out when it could not tell how far
 * apart the two entries are. Empty when there is no source at all. */
export function locationGuessSourceText(source) {
  const time = source?.time;
  if (!time) return '';
  const at = `${hour12Of(time.hour)}:${String(time.minute).padStart(2, '0')} ${isPmHour(time.hour) ? 'pm' : 'am'}`;
  const total = Math.round(source.minutesApart || 0);
  let apart = '';
  if (total > 0 && source.direction) {
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    const length = [hours && `${hours} h`, minutes && `${minutes} min`].filter(Boolean).join(' ');
    apart = ` (about ${length} ${source.direction})`;
  }
  return `Placed from your entry at ${at}${apart}.`;
}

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
export const TIMELINE_TRIP_LEG_WAY_THERE_TEXT = 'On the way.';
export const TIMELINE_TRIP_LEG_WAY_BACK_TEXT = 'On the way back.';

// 098 follow-up (098-Q1, the approved `phone-v3-trip.png`): each stop's date, how many entries a
// stay holds, the tag for the guessed ones, and the footnote under the open stops. The drawing also
// names the two home days; the Hub sends no home entries, so the footnote names none.
export const TIMELINE_TRIP_HOME_ENTRIES_NOTE_TEXT =
  'Entries at home before and after are not part of the trip.';

const WEEKDAY_SHORT_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function civilDayParts(value) {
  const match = typeof value === 'string' && value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  // UTC in and UTC out, so the phone's own time zone can never move the day.
  const weekday = WEEKDAY_SHORT_NAMES[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return { weekday, day, month: monthName(month), key: match[0] };
}

/** "Wed 3 March", "Thu 4 – Sat 6 March", "Sun 28 February – Tue 2 March"; empty without a date. */
export function tripLegDatesText(from, to) {
  const first = civilDayParts(from);
  const last = civilDayParts(to);
  const one = first || last;
  if (!one) return '';
  if (!first || !last || first.key === last.key) return `${one.weekday} ${one.day} ${one.month}`;
  const start = first.month === last.month
    ? `${first.weekday} ${first.day}`
    : `${first.weekday} ${first.day} ${first.month}`;
  return `${start} – ${last.weekday} ${last.day} ${last.month}`;
}

/** The line under a trip's title: "3–7 March", "28 February – 2 March", "3 March". */
export function tripDatesText(start, end) {
  const first = civilDayParts(start);
  const last = civilDayParts(end);
  const one = first || last;
  if (!one) return '';
  if (!first || !last || first.key === last.key) return `${one.day} ${one.month}`;
  return first.month === last.month
    ? `${first.day}–${last.day} ${last.month}`
    : `${first.day} ${first.month} – ${last.day} ${last.month}`;
}

const QUOTE_LENGTH = 80;

/** 'On the way: "<the entry's own words>"', on one line and cut short when long; the plain
 * "On the way." when there are no words. */
export function tripLegWayThereQuoteText(words) {
  const text = typeof words === 'string' ? words.replace(/\s+/g, ' ').trim() : '';
  if (!text) return TIMELINE_TRIP_LEG_WAY_THERE_TEXT;
  const letters = Array.from(text);
  const shown = letters.length > QUOTE_LENGTH
    ? `${letters.slice(0, QUOTE_LENGTH).join('').trimEnd()}…`
    : text;
  return `On the way: "${shown}"`;
}

export function tripLegEntryCountText(count) {
  return count === 1 ? '1 entry' : `${count} entries`;
}

export function tripLegGuessTagText(count) {
  return `${count} placed by guess · only you see it`;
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
