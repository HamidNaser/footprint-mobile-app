/**
 * 033 T002: every user-facing string and wording function of the phone's Timeline tab, in one
 * place -- the same job `homeScreenWording.js` (028) does for Home, following the same pattern
 * `timelineWording.js` (029) and `homeWording.js`/`calendarWording.js` already set on the web.
 *
 * <p>
 * The constitution's <b>Principle I (Ask, Don't Assert)</b> is non-negotiable: system-written
 * text may state a count, a place and a date, and may not assert what a day meant --
 * "celebration", "wedding", "funeral", "happy", "sad" -- enforced here by
 * `__tests__/timelineWording.test.js`'s sweep, not by convention alone.
 * </p>
 *
 * <p>
 * <b>FR-025</b> adds the phone's own rule: wording shared with the web Timeline MUST be the
 * same as the web's. The first section below is every export of the web's own
 * `src/pages/Timeline/timelineWording.js` (read with `git show origin/main:...`, never edited),
 * ported with the same name, the same text and the same behaviour -- including three strings
 * the web writes inline rather than through its own wording module ("Whose story",
 * "Travel to a year", "Jump to a year"), carried over here all the same because FR-025 binds
 * the words, not where the web happens to keep them. The second section is this feature's own
 * phone-only additions -- the empty and load-failure texts of the years list page, the media
 * area and the Gateway (parents) component -- which the web has no equivalent of to copy, and
 * which `research.md`/`spec.md` leave as draft text, not yet fixed elsewhere.
 * </p>
 *
 * <h3>Adding one</h3>
 *
 * <ol>
 *   <li>Export a `const` string, or a function returning one. Those, plus an array of strings
 *   and a plain object of strings, are the four shapes the test's sweep can read; it fails on
 *   anything else rather than skipping it.</li>
 *   <li>A function must return a string for every argument it is given -- `''` for an input it
 *   cannot word -- and must never throw.</li>
 *   <li>State a fact, and say nothing about what it meant.</li>
 * </ol>
 */

// ---------------------------------------------------------------------------------------------
// Ported from the web's own timelineWording.js and TimelinePage.jsx/LifelineYearNav.jsx
// (FR-025) -- these words are the web's, not drafts, and must not drift from them.
// ---------------------------------------------------------------------------------------------

/**
 * The offer below the highlights, where `count` is the number of visible memories not already
 * shown. There is no offer when it is 0 -- every memory of the year is already a highlight, or
 * already shown.
 */
export function timelineMoreMemoriesText(count, year) {
  if (!Number.isInteger(count) || count <= 0) return '';
  if (!Number.isInteger(year)) return '';
  return `and ${count} more memories from ${year}`;
}

/** The way from Show all back to the highlights. */
export const TIMELINE_BACK_TO_HIGHLIGHTS_TEXT = 'Back to highlights';

/** The badge on a memory the owner hid, shown in Show all only. */
export const TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT = 'hidden from highlights';

/** The way back into highlights for a hidden trip -- the owner's own hidden trips, and the
 * viewer's own per-viewer dismissal alike. */
export const TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT = 'Show in highlights';

/** Show all's last group, for year-precision memories with no month to sit under. */
export function timelineSometimeInYearText(year) {
  if (!Number.isInteger(year)) return '';
  return `Sometime in ${year}`;
}

/** The way from an expanded memory to the Journal, on the viewer's own memories only (FR-021). */
export const TIMELINE_OPEN_IN_JOURNAL_TEXT = 'Open in Journal';

/**
 * Shown instead of an empty row when the memory behind it is not found or not visible to the
 * viewer -- told apart from {@link TIMELINE_MEMORY_LOAD_ERROR_TEXT}, which is every other
 * failure, because the two have different ways back: this one has none.
 */
export const TIMELINE_MEMORY_UNAVAILABLE_TEXT = "This memory isn't available any more";

/** Shown with {@link TIMELINE_RETRY_BUTTON_TEXT} when a memory's fetch fails for any reason
 * other than "not found or not visible". */
export const TIMELINE_MEMORY_LOAD_ERROR_TEXT = "Couldn't load this memory";

/** The retry button beside {@link TIMELINE_MEMORY_LOAD_ERROR_TEXT} and
 * {@link TIMELINE_YEAR_LOAD_ERROR_TEXT}. */
export const TIMELINE_RETRY_BUTTON_TEXT = 'Try again';

/**
 * Shown instead of an empty year when its highlights cannot be worked out (sharing fails
 * closed -- a failed read must never look like a year with nothing in it, FR-026).
 */
export const TIMELINE_YEAR_LOAD_ERROR_TEXT = "Couldn't load this year";

/** Shown to the owner while they are typing their own caption, before they save it (FR-006). */
export const TIMELINE_CAPTION_VISIBILITY_HINT_TEXT =
  'Everyone who can open your Timeline will see this.';

/**
 * A failed caption save keeps the editor open with this, and the previous caption unchanged
 * (FR-027). The same text, for the same reason, says so on a card or row when a star, a Hide, a
 * trip Hide, a dismiss or an Undo write fails -- "the write failed, try again, nothing
 * changed" is one fact, not a different one per control, so it is one export (the web's own
 * `TIMELINE_CAPTION_SAVE_ERROR_TEXT`).
 */
export const TIMELINE_CAPTION_SAVE_ERROR_TEXT = "Couldn't save. Try again";

/** A viewer's own dismissal of an automatic pick -- a trip, or a gathering (FR-014). */
export const TIMELINE_NOT_FOR_ME_TEXT = 'Not for me';

/** Marks a trip in the owner's hidden-trips list that is hidden for this viewer only (phone
 * dismissal), not for everyone. */
export const TIMELINE_HIDDEN_FOR_YOU_ONLY_TEXT = 'hidden for you only';

/** Replaces {@link TIMELINE_NOT_FOR_ME_TEXT} right after it is tapped. */
export const TIMELINE_UNDO_TEXT = 'Undo';

/**
 * The reason chips a highlight carries, naming why it was picked -- a fact about the pick, and
 * nothing about what the day meant (Principle I). `starred` is the one the owner or viewer set
 * themselves; the rest are the app's own guesses.
 */
export const TIMELINE_REASON_CHIP_LABELS = {
  lifeEvent: 'Life event',
  trip: 'Trip',
  yourStory: 'Your story',
  firstVisit: 'First visit',
  starred: '★ starred',
};

/**
 * The one reason chip that carries a count: how many people are in a detected gathering. A
 * count below 1 produces no text -- a gathering always has at least one other person, by
 * definition, so a count under that is not a real gathering to report.
 */
export function timelineGatheringReasonText(count) {
  if (!Number.isInteger(count) || count <= 0) return '';
  return `A gathering of ${count}`;
}

/**
 * A trip row's own title, built from the trip event's own title -- a place name the person's
 * data already has, never an invented sentence about the trip (FR-006 on the web).
 */
export function timelineTripToText(title) {
  if (!title || typeof title !== 'string') return '';
  return `Trip to ${title}`;
}

/** The highlights list's own heading, paired with its count (FR-011). */
export const TIMELINE_HIGHLIGHTS_HEADING_TEXT = 'Highlights';

/**
 * Shown instead of the highlights list when a year has none at all (FR-011, FR-015; spec Edge
 * Cases: "a year with nothing photographed or highlighted: it says so in each place";
 * prototype state `quiet`). Carried over verbatim from the web's own `LifelineYearPage.jsx`
 * (its `lifeline-empty` block, read with `git show origin/main:...`, never edited) rather than
 * from its `timelineWording.js` module, the same way "Whose story" and "Travel to a year" are
 * carried over above -- FR-025 binds the words, not where the web happens to keep them.
 */
export const TIMELINE_HIGHLIGHTS_EMPTY_TEXT = 'No moments captured for this year yet.';

/** The second line of the same empty state (FR-011/FR-015), offering the one way out of it. */
export const TIMELINE_HIGHLIGHTS_EMPTY_HINT_TEXT = 'Add a journal entry to start filling this chapter.';

/** Show all's own heading, naming whose year it is and how many memories it holds (FR-016). */
export function timelineAllMemoriesHeadingText(name, count) {
  if (!name || typeof name !== 'string') return '';
  if (!Number.isInteger(count) || count < 0) return '';
  return `${name} · all ${count} memories`;
}

/** The control that hides one of the owner's own memories from highlights (FR-012). */
export const TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT = 'Hide from highlights';

/** The trip media page's left-page heading, naming the year the trip belongs to (FR-008). */
export function timelineAllOfYearText(year) {
  if (!Number.isInteger(year)) return '';
  return `← All of ${year}`;
}

/** The owner's way to add a caption to a year that has none (FR-006). */
export const TIMELINE_ADD_CAPTION_TEXT = 'Add a caption';

/** Marks the app's own caption line as built from the year's highlights -- never left to read
 * as if the owner wrote it themselves (FR-006). */
export const TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT = 'From your highlights';

/** The owner's one-click way into the caption editor (FR-006). */
export const TIMELINE_EDIT_CAPTION_TEXT = 'Edit caption';

/** The owner's one-click way to turn the caption off (FR-006, constitution IV). */
export const TIMELINE_TURN_OFF_CAPTION_TEXT = 'Turn off caption';

/** The caption editor's own Save and Cancel (FR-006). */
export const TIMELINE_CAPTION_SAVE_BUTTON_TEXT = 'Save';
export const TIMELINE_CAPTION_CANCEL_BUTTON_TEXT = 'Cancel';

/** The character counter under the caption editor, e.g. "12 / 120" (FR-006, 1 to 120 characters). */
export function timelineCaptionCounterText(length) {
  if (!Number.isInteger(length) || length < 0) return '';
  return `${length} / 120`;
}

/** The heading over the owner's own hidden trips, in Show all (FR-016). */
export const TIMELINE_HIDDEN_TRIPS_HEADING_TEXT = 'Hidden trips';

/** The expand control every memory row carries, for any viewer, and its own label in each of
 * its two states (FR-018). */
export const TIMELINE_EXPAND_MEMORY_TEXT = 'Expand';
export const TIMELINE_COLLAPSE_MEMORY_TEXT = 'Collapse';

/** Shown in the expanded panel while the memory's own fetch is in flight (FR-023). */
export const TIMELINE_MEMORY_LOADING_TEXT = 'Loading…';

/**
 * Fix (final whole-branch review, C2/I1): a small, non-blocking indicator for the window a
 * write-triggered refresh is in flight (`useTimelineData.js`'s `useTimelineYear` ->
 * `isRefreshing`) -- shown alongside the year's existing content, which stays mounted and on
 * screen throughout, never a replacement for it. See `TimelineScreen.js`'s own header for why
 * that matters (FR-014's Undo, the highlights scroll position, and an open memory panel all
 * depend on nothing unmounting here).
 */
export const TIMELINE_REFRESHING_TEXT = 'Updating…';

/**
 * The generations heading over the people rail -- the web's own `<h4>` text
 * (`TimelinePage.jsx`), never collected into the web's `timelineWording.js` but carried over
 * here verbatim because FR-025 binds the words, not where the web keeps them.
 */
export const TIMELINE_WHOSE_STORY_HEADING_TEXT = 'Whose story';

/**
 * The heading over the year navigator -- the web's own text when it is not showing its "At an
 * age" view (`TimelinePage.jsx`). The phone has no "at an age" view at all (FR-028 drops it),
 * so the phone always shows this one.
 */
export const TIMELINE_TRAVEL_TO_A_YEAR_TEXT = 'Travel to a year';

/**
 * The year-calendar popup's own title -- the web's own text (`LifelineYearNav.jsx`), and the
 * exact words FR-005 binds for "Jump to a year" (grouped by decade).
 */
export const TIMELINE_JUMP_TO_A_YEAR_TEXT = 'Jump to a year';

// ---------------------------------------------------------------------------------------------
// This feature's own phone-only additions -- draft text (spec's prototype note), not yet fixed
// anywhere else, for the years list page, the media area and the Gateway (parents) component.
// ---------------------------------------------------------------------------------------------

/**
 * Draft: a person with no years at all yet (spec Edge Cases: "a person with no years: the list
 * says years appear as entries are added").
 */
export const TIMELINE_YEARS_EMPTY_TEXT = 'Years appear here as entries are added.';

/**
 * Draft: the years list could not load at all (spec Edge Cases: "the Timeline cannot be
 * loaded: it says so with 'Try again', never an empty list"), paired with
 * {@link TIMELINE_RETRY_BUTTON_TEXT}.
 */
export const TIMELINE_YEARS_LOAD_ERROR_TEXT = "Couldn't load the Timeline";

/**
 * A year with nothing photographed (spec Edge Cases: "a year with nothing photographed or
 * highlighted: it says so in each place"). T008 names this text exactly, so it is quoted here
 * rather than drafted.
 */
export const TIMELINE_MEDIA_EMPTY_TEXT = 'Nothing was photographed this year.';

/** Draft: one photo or video in the media strip failed to load, paired with
 * {@link TIMELINE_RETRY_BUTTON_TEXT}. */
export const TIMELINE_MEDIA_LOAD_ERROR_TEXT = "Couldn't load this photo or video";

/**
 * Draft: the parents offered below the highlights at the start of a life (FR-017, Gateway)
 * could not be worked out. Gateway has no "empty" text of its own -- when there are no parents
 * to offer it simply does not appear, which is not a failure to report.
 */
export const TIMELINE_GATEWAY_LOAD_ERROR_TEXT = "Couldn't load their parents";

/**
 * Draft: Gateway's own heading, title and explanation (FR-017; 033 T026). The web's own
 * `LifelineMoments.jsx` carries "Generational gateway" / "Turn the page into a parent's life" /
 * "You've reached the beginning of this story — continue the line." -- the phone keeps the
 * kicker and the explanation verbatim, but drops "page" from the title: the phone has no book to
 * turn a page of (`PeopleRail.js`'s own header drops the same book metaphor for the same reason,
 * FR-028), and wording is settled only where `spec.md` states it, which this is not.
 */
export const TIMELINE_GATEWAY_KICKER_TEXT = 'Generational gateway';
export const TIMELINE_GATEWAY_TITLE_TEXT = "Continue into a parent's life";
export const TIMELINE_GATEWAY_SUBTITLE_TEXT =
  "You've reached the beginning of this story — continue the line.";

/** Draft: a Gateway branch's own second line -- the parent's birth year, the year their own
 * Timeline begins. A non-integer year produces no text rather than a sentence naming no year --
 * and so does `0`, the backend's own "unknown birth year" sentinel (`LifelinePersonResponse.BirthYear`
 * is a non-nullable `int`), matching `PeopleRail.js`'s own `!person?.birthYear` guard: "from 0" would
 * read as a real year, not as the absence of one. */
export function timelineGatewayFromYearText(birthYear) {
  if (!Number.isInteger(birthYear) || birthYear <= 0) return '';
  return `from ${birthYear}`;
}

// ---------------------------------------------------------------------------------------------
// 036 T002: Same year's own additions. Strings spec.md quotes (FR-003, FR-012, FR-014, FR-016,
// FR-022, FR-023, FR-026, FR-027) are reproduced verbatim below and must not drift from it;
// everything else here is draft text in the same tone, left unquoted by spec.md on purpose
// (`Wording quoted in this spec binds; other wording in the prototype is draft.`).
// ---------------------------------------------------------------------------------------------

/** The switch atop the Timeline tab's list of years (FR-001: "Generations · Same year"). */
export const TIMELINE_GENERATIONS_TAB_TEXT = 'Generations';
export const TIMELINE_SAME_YEAR_TAB_TEXT = 'Same year';

/**
 * The Month view's own offer to open the year it is showing whole (FR-022, quoted exactly).
 * Distinct from {@link timelineAllOfYearText}'s "← All of <year>", which is the trip media
 * page's own left-page heading, not this calendar option.
 */
export function timelineWholeOfYearText(year) {
  if (!Number.isInteger(year)) return '';
  return `The whole of ${year}`;
}

const SAME_YEAR_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** The picked month's own heading, e.g. "June 2019" (FR-023, quoted exactly). `month` is 1-12. */
export function timelineMonthYearHeadingText(month, year) {
  if (!Number.isInteger(month) || month < 1 || month > 12) return '';
  if (!Number.isInteger(year)) return '';
  return `${SAME_YEAR_MONTH_NAMES[month - 1]} ${year}`;
}

/** The way from a picked month back to the whole year (FR-023, quoted exactly). */
export const TIMELINE_SEE_WHOLE_YEAR_TEXT = 'See whole year';

/**
 * 036 T022 -- what a month heading in Same year's list offers (FR-023's "Picking a month, from the
 * calendar or <b>a month heading</b>, MUST scroll the list to it and limit the large photo, rows and
 * map to it").
 *
 * <p>
 * Draft text, not quoted by `spec.md`: the words themselves are the approved prototype's, where
 * every month heading carries "show above" and the picked one reads "shown above" (the prototype's
 * own `<small>` beside the month's name). They say what the tap does in terms of what the reader
 * sees -- the photos, the rows and the map are literally above the list -- rather than naming a
 * mechanism, and the picked one is a statement of where things already are, which is also the way
 * back (tapping it again restores the whole year).
 * </p>
 */
export const TIMELINE_SHOW_MONTH_ABOVE_TEXT = 'show above';
export const TIMELINE_MONTH_SHOWN_ABOVE_TEXT = 'shown above';

/**
 * A person's part of the year, for a period in which they simply have nothing saved
 * (FR-026, quoted exactly: "Nothing saved for <period>"). `period` is already worded, e.g.
 * "June 2019" ({@link timelineMonthYearHeadingText}) or a year.
 */
export function timelineNothingSavedText(period) {
  if (!period || typeof period !== 'string') return '';
  return `Nothing saved for ${period}`;
}

/** A person's part of a year before their birth year -- no age shown alongside it
 * (FR-026, quoted exactly). */
export const TIMELINE_NOT_BORN_YET_TEXT = 'Not born yet';

/** A person's part of a year after the year they died, with nothing of theirs dated that year
 * (FR-026, quoted exactly: "Died in <year>"). */
export function timelineDiedInYearText(year) {
  if (!Number.isInteger(year)) return '';
  return `Died in ${year}`;
}

/**
 * A person's card, row or part of the list when their own fetch failed (FR-026, quoted exactly
 * as one phrase, unlike {@link TIMELINE_MEMORY_LOAD_ERROR_TEXT} + {@link TIMELINE_RETRY_BUTTON_TEXT},
 * which this feature's own card/row combines into a single line instead of two controls).
 */
export const TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT = "Couldn't load · Try again";

/** Draft: a person's card, row or part of the list while their own fetch is still in flight
 * (FR-026/FR-027 -- a loading person must never be drawn as empty). */
export const TIMELINE_SAME_YEAR_LOADING_TEXT = 'Loading…';

/** Draft: a person's row for a period in which they have memories but no photo or video at all
 * (FR-026's "Someone with memories but no photos or videos in the period MUST have their row
 * say so", FR-018's "A row with no photos ... says there are none"). */
export const TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT = 'No photos or videos for this period.';

/** "There is nothing yet", said only once every chosen person has loaded and every one of them
 * has nothing at all (FR-027, quoted exactly) -- never shown while any of them is still loading
 * or failed, which would read as a false "nothing" (sharing/loading fails closed). */
export const TIMELINE_SAME_YEAR_NOTHING_YET_TEXT = 'There is nothing yet';

/**
 * The count line for a month, or {@link timelineSometimeInYearText}'s year-only group, in which
 * a person has memories but no highlight (FR-014, quoted exactly: "Sami: 2 memories →").
 *
 * <p>
 * <b>036 T030:</b> one memory is "1 memory", not "1 memories". FR-014 quotes the plural form
 * only, and the approved `quiet-month` state draws both ("Sami: 2 memories →" beside "Yusuf: 1
 * memory →"), so the singular is settled by the picture rather than invented here. It is the same
 * singular/plural pair {@link timelineMoreMemoriesText} and `SameYearYears.js`'s own card label
 * already keep.
 * </p>
 */
export function timelineMemoriesCountLineText(name, count) {
  if (!name || typeof name !== 'string') return '';
  if (!Number.isInteger(count) || count <= 0) return '';
  return `${name}: ${count} ${count === 1 ? 'memory' : 'memories'} →`;
}

/**
 * The offer to see one person's full year beyond what is already shown (FR-016, quoted
 * exactly: "<name>: and N more"). Distinct from the ported {@link timelineMoreMemoriesText},
 * which words the web's own single "and N more memories" line below the highlights, not this
 * per-person line. The list it opens carries {@link TIMELINE_BACK_TO_HIGHLIGHTS_TEXT}, already
 * exported above (FR-016: "That list MUST be as on a person's own year page").
 */
export function timelineSameYearAndMoreText(name, count) {
  if (!name || typeof name !== 'string') return '';
  if (!Number.isInteger(count) || count <= 0) return '';
  return `${name}: and ${count} more`;
}

/**
 * The way back to everyone chosen, after tapping one face down to just that person (FR-017,
 * quoted exactly for three: "Show all three"; `count` 2 draft-words "the equivalent for two
 * chosen" the same spec sentence leaves unquoted).
 */
export function timelineShowAllChosenText(count) {
  if (!Number.isInteger(count)) return '';
  if (count === 3) return 'Show all three';
  if (count === 2) return 'Show both';
  return '';
}

/**
 * Draft (036 T027): what tapping the face beside a listed memory does (FR-017: "Tapping the face
 * beside a listed memory MUST show only that person"), said to a screen reader as the face's own
 * hint rather than folded into its label -- the same shape
 * {@link TIMELINE_FACE_OPENS_YEARS_HINT_TEXT} below keeps for the people rail's faces, so the two
 * faces on one page announce their two different meanings the same way. The way back is
 * {@link timelineShowAllChosenText}, which is drawn as words and needs no hint.
 */
export const TIMELINE_SHOW_ONLY_PERSON_HINT_TEXT = 'Shows only this person';

/**
 * Draft: what tapping a face on the people rail does, said to a screen reader as the face's own
 * hint rather than folded into its label (`PeopleRail.js`'s `faceHint`). This is Generations'
 * meaning of a tap -- it opens that person's years (FR-033) -- and it is the rail's own default,
 * the same way {@link TIMELINE_WHOSE_STORY_HEADING_TEXT} is its default heading, so a caller that
 * passes nothing still announces something. Same year, where a tap chooses or leaves out a person
 * instead (FR-003), passes its own hint.
 */
export const TIMELINE_FACE_OPENS_YEARS_HINT_TEXT = "Opens this person's years";

/**
 * Draft: Same year's own answer to the hint above -- what tapping a face means there (FR-003:
 * "tapping a face MUST choose or leave out that person"). 036 T008 flagged this for its callers:
 * the rail defaults to Generations' meaning, which would tell a screen reader that a tap opens
 * somebody's years when on Same year it does nothing of the kind.
 */
export const TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT = 'Chooses or leaves out this person';

/**
 * Draft: Same year's own heading above the people rail, where the row is a set of people to
 * choose from rather than one life to follow (the approved `years` / `years-one` prototype
 * states). Generations keeps {@link TIMELINE_WHOSE_STORY_HEADING_TEXT}, the rail's own default.
 */
export const TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT = 'Whose story · Tap to choose';

/** Draft: the note beside a lone chosen face on Same year, saying why tapping it again does
 * nothing (FR-003: "the last chosen person MUST stay chosen, with a note saying at least one
 * stays selected"). */
export const TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT = 'At least one person stays selected.';

/**
 * The year page's own way back to the list of years (FR-008, which quotes the control as
 * "**‹ Years**"). Only the word is wording: the "‹" is the back glyph `SameYearHeader.js` draws
 * beside it from the app's own icons -- the same `arrow-back` `YearHeader.js` already draws for
 * Generations, kept distinct from the year arrows' own chevrons (prototype states `year`,
 * `year-two`, `month`).
 */
export const TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT = 'Years';

/** The year page's own switch between the photo strip and the shared map (FR-008, quoted
 * exactly: "Photos | Map"). */
export const TIMELINE_PHOTOS_TAB_TEXT = 'Photos';
export const TIMELINE_MAP_TAB_TEXT = 'Map';

/** The map's own mark for a place the viewer may only see roughly, never a precise pin
 * (FR-012: "show a roughly known place as an area"). It names the area and nothing else; it is
 * what a reader who cannot see the map at all is told, and the fallback for an area whose person
 * has no name yet. */
export const TIMELINE_MAP_APPROXIMATE_AREA_TEXT = 'Approximate area';

/**
 * 036 T029 -- the same area, as the map itself labels it: <b>whose</b> it is, and that it is only
 * roughly where they were.
 *
 * <p>
 * The draft of {@link TIMELINE_MAP_APPROXIMATE_AREA_TEXT} said whose it was would be left to the
 * face alone. User Story 5's Scenario 3 is more demanding than that -- "Given a place the viewer
 * may only see roughly, Then it is an area, <i>saying whose it is</i>" -- and so is the approved
 * prototype, whose own area is labelled "Sami / about here" in words rather than by a face. So
 * the name is in the label, and the face stays as well.
 * </p>
 *
 * <p>
 * A person with no name yet falls back to the bare {@link TIMELINE_MAP_APPROXIMATE_AREA_TEXT}:
 * "· about here" beside nobody says less than nothing.
 * </p>
 */
export function timelineMapApproximateAreaText(name) {
  const who = typeof name === 'string' ? name.trim() : '';
  return who ? `${who} · about here` : TIMELINE_MAP_APPROXIMATE_AREA_TEXT;
}

/**
 * 036 T030 -- <b>a person's own real name</b>, stripped of a defensive "Generation · Name" prefix
 * some lineage sources carry; never the viewer's "You" label, even when `person.isSelf`.
 *
 * <p>
 * This is what an `Avatar`'s `name` prop must always receive: `Avatar.js`'s `initialsFor` takes
 * its initial from whatever string it is given, and "You" is not anybody's name -- it produced a
 * "Y" initial on the viewer's own avatar until this was split out from {@link timelineShortName}.
 * </p>
 *
 * <p>
 * <b>Why it lives in the wording module.</b> It was written in `PeopleRail.js` (033 T023, ported
 * from the web's own `LineageRail.jsx`), which still exports both under their original names so
 * `Gateway.js` and that file's own tests are untouched. T030 moved the definitions here because
 * `sameYear/sameYearModel.js` -- which words the count lines and the "and N more" offers -- is a
 * deliberately pure module that imports no React at all, and a second copy of the rule in it is
 * exactly how two surfaces of one page end up calling the same person two different things.
 * </p>
 */
export function timelineRealName(person) {
  if (!person) return '';
  return String(person.name || '').replace(/^.*·\s*/, '');
}

/**
 * 036 T030 -- <b>"You" for the signed-in reader, their real name for anybody else</b> (the web's
 * own `shortName`). For display text -- captions, row labels, count lines, what a screen reader
 * is told -- and never for an `Avatar`'s `name` prop; use {@link timelineRealName} there.
 *
 * <p>
 * Every approved prototype state of 036 that names the reader names them "You": the year page's
 * rows ("You 27 · 7"), each listed memory's own line ("You · 8 Jan · Amman"), the full-screen
 * photo's caption, the quiet-month count line ("You: 2 memories →"), the "and N more" offer and
 * the people rail. `isSelf` is read strictly -- an unknown `isSelf` falls back to the real name
 * rather than calling a relative "You", which is the fail-safe direction for a label whose whole
 * job is saying whose something is (SC-001).
 * </p>
 */
export function timelineShortName(person) {
  if (!person) return '';
  return person.isSelf ? 'You' : timelineRealName(person);
}

// ---------------------------------------------------------------------------------------------
// 041 T005: Same age's own additions. Strings quoted by spec.md (FR-012 through FR-016) and by
// tasks.md (T013, T014, T015) are reproduced verbatim below and must not drift from them;
// everything else here is draft text in the same tone.
//
// Same age's own state wording ("Not {N} yet", "Died in {year}, at {age}", "Nothing saved at
// {N} ({year})"/"Nothing saved in {Month} {year}") is a deliberately different family from Same
// year's ("Not born yet", "Died in {year}", "Nothing saved for {period}") -- FR-015 forbids this
// feature from ever showing the first of those, so its words get their own exports rather than
// reusing Same year's, even where the two features' texts happen to coincide today ("Couldn't
// load · Try again").
// ---------------------------------------------------------------------------------------------

/** The Timeline tab's switch, third label (FR-001: "Generations, Same year and Same age"). */
export const TIMELINE_SAME_AGE_TAB_TEXT = 'Same age';

/**
 * A person's part of the whole age, for an age at which they simply have nothing saved
 * (FR-012, quoted exactly: "Nothing saved at 30 (1993)").
 */
export function timelineSameAgeNothingSavedAtText(age, year) {
  if (!Number.isInteger(age) || age < 0) return '';
  if (!Number.isInteger(year)) return '';
  return `Nothing saved at ${age} (${year})`;
}

/**
 * A person's part of one picked month of the age, for a month in which they have nothing saved
 * (FR-012, quoted exactly: "Nothing saved in March 1993"). Built on
 * {@link timelineMonthYearHeadingText} rather than a second month-name list, so the two cannot
 * name a month differently.
 */
export function timelineSameAgeNothingSavedInMonthText(month, year) {
  const heading = timelineMonthYearHeadingText(month, year);
  return heading ? `Nothing saved in ${heading}` : '';
}

/** A person's part of an age they have not reached yet, with no year shown beside it (FR-012,
 * quoted exactly: "Not 56 yet"). Never "Not born yet" -- see `sameAgeModel.js`'s own header for
 * why that case cannot arise in Same age at all (FR-015). */
export function timelineSameAgeNotYetText(age) {
  if (!Number.isInteger(age) || age < 0) return '';
  return `Not ${age} yet`;
}

/** A person's part of an age after the year they died, naming the age they died at (FR-012,
 * quoted exactly: "Died in 1985, at 45") -- shown alone, or beside anything dated that year when
 * there is something (FR-012's "anything dated then still shows"). */
export function timelineSameAgeDiedAtText(deathYear, ageAtDeath) {
  if (!Number.isInteger(deathYear)) return '';
  if (!Number.isInteger(ageAtDeath)) return '';
  return `Died in ${deathYear}, at ${ageAtDeath}`;
}

/** A person's part of the list, the page or the calendar when their own fetch failed (FR-012,
 * quoted exactly as one phrase, as Same year's own `TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT` is). */
export const TIMELINE_SAME_AGE_LOAD_ERROR_TEXT = "Couldn't load · Try again";

/** Draft: a person's part while their own fetch is still in flight (FR-012's "that it is
 * loading"; FR-016 -- a loading person must never be drawn as empty). */
export const TIMELINE_SAME_AGE_LOADING_TEXT = 'Loading…';

/** "There is nothing here yet", said only once every chosen person shown has loaded and every
 * one of them has nothing at all (spec Edge Cases: "Everyone shown has nothing at all"). Never
 * shown while any of them is still loading or failed, which would read as a false "nothing". */
export const TIMELINE_SAME_AGE_NOTHING_YET_TEXT = 'There is nothing here yet';

/** The dropped-person line (FR-013, quoted exactly by spec's own acceptance scenario: "Grandpa ·
 * Yusuf isn't shown: no birth year saved"). `relationship` is the word over their face
 * ("Grandpa"); `name` is their own, never "You" -- a dropped person is never the reader
 * (`sameAgeModel.js`'s `isDropped`). */
export function timelineSameAgeDroppedText(relationship, name) {
  if (!relationship || typeof relationship !== 'string') return '';
  if (!name || typeof name !== 'string') return '';
  return `${relationship} · ${name} isn't shown: no birth year saved`;
}

/** The reader-without-a-birth-year message (FR-014; `040-same-age-web`'s own data-model.md,
 * quoted verbatim: "Same age needs your birth year"). */
export const TIMELINE_SAME_AGE_NEEDS_BIRTH_YEAR_TEXT = 'Same age needs your birth year';

/** The button beside it (FR-014, quoted exactly: "Add your birth year"), which opens the
 * reader's Profile edit form at the birth date. */
export const TIMELINE_ADD_BIRTH_YEAR_TEXT = 'Add your birth year';

/** 041 T007 -- the heading over the list of ages, Same year's own
 * {@link TIMELINE_TRAVEL_TO_A_YEAR_TEXT} worded for an age instead of a year (prototype:
 * "TRAVEL TO AN AGE"). Draft, not quoted by spec.md. */
export const TIMELINE_TRAVEL_TO_AN_AGE_TEXT = 'Travel to an age';

/** 041 T007 -- the age page's own back control, Same year's own
 * {@link TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT} worded for ages (prototype: "‹ Ages"). Draft, not
 * quoted by spec.md. */
export const TIMELINE_SAME_AGE_BACK_TO_AGES_TEXT = 'Ages';

/**
 * 041 T008 -- the opened age's own footer line for the whole age shown, Same year's own
 * {@link timelineWholeOfYearText} worded for an age: there is no one shared year to name here, so
 * the age itself is what the footer names ("The whole of age 30"). Draft, not quoted by spec.md.
 */
export function timelineSameAgeWholeOfAgeText(age) {
  if (!Number.isInteger(age) || age < 0) return '';
  return `The whole of age ${age}`;
}

/**
 * 041 T008 -- the opened age's own footer line for a picked month, Same year's own
 * {@link timelineMonthYearHeadingText} worded for an age ("June · Age 30") rather than a year,
 * for the same reason {@link timelineSameAgeWholeOfAgeText} is its own function. Draft, not
 * quoted by spec.md.
 */
export function timelineSameAgeMonthHeadingText(month, age) {
  if (!Number.isInteger(month) || month < 1 || month > 12) return '';
  if (!Number.isInteger(age) || age < 0) return '';
  return `${SAME_YEAR_MONTH_NAMES[month - 1]} · Age ${age}`;
}

/**
 * 041 T020 -- the age page's own way back from a picked month to the whole age, Same year's own
 * {@link TIMELINE_SEE_WHOLE_YEAR_TEXT} worded for an age, for the same reason
 * {@link timelineSameAgeWholeOfAgeText} is its own function: there is no one shared year on this
 * page to offer, so "See whole year" names a thing the screen does not have. FR-011 says the same
 * in its own words ("with a way back to **the whole age**"), and the approved prototype's own
 * `month`/`no-photos`/`nothing-month` states all draw "See whole age" here. Draft text, not quoted
 * by spec.md.
 */
export const TIMELINE_SAME_AGE_SEE_WHOLE_TEXT = 'See whole age';

/** 041 T008, FR-006 (quoted exactly): "a year-only memory under 'Sometime that year'" -- Same
 * age's own counterpart of Same year's {@link timelineSometimeInYearText}, which names a single
 * shared year Same age does not have; each person's own year is already on their row above it. */
export const TIMELINE_SAME_AGE_SOMETIME_TEXT = 'Sometime that year';
