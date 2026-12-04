/**
 * 033 T003: the Timeline tab's own pure-logic model -- no React, no screens, nothing that
 * touches the network. Every later Timeline component imports from here rather than
 * recomputing any of this for itself.
 *
 * <p>
 * Ported in semantics (never in code -- the web and this app are separate repositories with
 * no shared module) from the web's own `src/pages/Timeline/lifelineUtils.js` (029) and
 * `src/pages/Timeline/components/LifelineMediaPage.jsx`'s `galleryOf`/`placesOf`, read with
 * `git show origin/main:...`, never edited.
 * </p>
 *
 * <p>
 * <b>Nothing here constructs a `Date`.</b> A stored date is a calendar day (FR-024, SD-03),
 * and `new Date('2019-01-01')` is UTC midnight -- rendering or grouping it anywhere west of
 * Greenwich reads back 31 December 2018, moving a memory into the wrong year. Every date this
 * file touches is read by regex, the same discipline `src/utils/periodDate.js` already
 * enforces for period dates, and month names come from that module's own `monthName` so there
 * is only one twelve-word list in this app, not a second copy here.
 * </p>
 */

import { monthName, monthNameShort } from '../../utils/periodDate';
import { timelineSometimeInYearText } from './timelineWording';

/**
 * The year page's own name-and-age line (FR-004): "<name>", "<name> · age N", or, on a
 * relative's Timeline, either of those with " · <relationship>" appended.
 *
 * <p>
 * The age is omitted in exactly two cases, per FR-004: the birth year is unknown
 * (`person.birthYear` is not a positive integer -- the backend's `LifelinePersonResponse.BirthYear`
 * is a non-nullable `int` and writes the literal `0` to mean "unknown", the same convention
 * `PeopleRail.js`'s own `!person?.birthYear` guard and the web's `age !== 0` guard both already
 * apply), and `year` is the birth year itself -- never showing "age 0" for either reason. The
 * relationship is appended only when it is given AND
 * `person.isSelf` is not true: a viewer's own Timeline never names their relationship to
 * themselves.
 * </p>
 *
 * <p>
 * <b>Judgment call:</b> the web's own `yearHeaderLine(person, age, isBirthYear)` takes the age
 * and the birth-year flag pre-computed by its caller (`TimelinePage.jsx`). This task's brief
 * names the signature `yearHeaderLine(person, year)`, so the age and the birth-year check are
 * computed in here instead, from `person.birthYear` -- there is no separate age-computation
 * helper elsewhere in this app yet for a caller to share. A later task is free to add one and
 * have this delegate to it.
 * </p>
 *
 * @param {{name: string, birthYear?: number, relationship?: string, isSelf?: boolean}} person
 * @param {number} year the open year
 * @returns {string} empty when there is no person, or no name, to show
 */
export function yearHeaderLine(person, year) {
  if (!person || !person.name) return '';

  // A birth year of 0 is the backend's own "unknown" sentinel, not a real year -- treat it the
  // same way PeopleRail.js's `!person?.birthYear` and the web's `age !== 0` guard both already do.
  const birthYearKnown = Number.isInteger(person.birthYear) && person.birthYear > 0;
  const yearKnown = Number.isInteger(year);
  const isBirthYear = birthYearKnown && yearKnown && year === person.birthYear;
  const showAge = birthYearKnown && yearKnown && !isBirthYear;

  let line = person.name;
  if (showAge) line += ` · age ${year - person.birthYear}`;
  if (person.relationship && !person.isSelf) line += ` · ${person.relationship}`;
  return line;
}

/**
 * Groups a list of year rows into descending decade buckets, each bucket's own rows also
 * newest first -- "Jump to a year" (FR-005), grouped by decade. Every row needs only a
 * `.year` field; every other field on it is carried through untouched, so a row already
 * carrying a highlight count or a caption keeps it.
 *
 * @param {Array<{year: number}>} years
 * @returns {Array<{decade: number, rows: Array}>}
 */
export function groupByDecade(years) {
  const buckets = new Map();
  for (const row of years || []) {
    const decade = Math.floor(row.year / 10) * 10;
    if (!buckets.has(decade)) buckets.set(decade, []);
    buckets.get(decade).push(row);
  }
  return [...buckets.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([decade, rows]) => ({
      decade,
      rows: rows.sort((a, b) => b.year - a.year),
    }));
}

const MONTHS_IN_YEAR = 12;

/**
 * The calendar month (1-12) a civil date string falls in, read by regex -- never through a
 * `Date`, for the reason this file's own header explains. `null` for anything that is not a
 * `YYYY-MM-DD` (or a full ISO instant's date half), so a malformed value is left out of every
 * group rather than guessed into one.
 */
function calendarMonthOf(dateValue) {
  if (typeof dateValue !== 'string') return null;
  const match = dateValue.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > MONTHS_IN_YEAR) return null;
  return month;
}

/**
 * Every memory of a year, grouped by its stored civil month, January to December, with a
 * last "Sometime in &lt;year&gt;" group for anything known only to the year (FR-024: a date
 * shows at its stored precision, never guessed into a month it was not given). Each group is
 * `{ key, label, items }` -- `key` is the month number for a calendar month and the string
 * `'sometime'` for the last group, both stable and unique for a list key.
 *
 * <p>
 * A missing `datePrecision` defaults to `'day'`, matching the stored-date contract
 * (029 `contracts/lifeline-year-fields.md` §2) for entries written before the field existed.
 * </p>
 *
 * @param {Array<{date: string, datePrecision?: 'day'|'month'|'year'}>} memories
 * @param {number} year the open year, for the "Sometime in" label
 * @returns {Array<{key: number|'sometime', label: string, items: Array}>}
 */
export function groupByMonthWithSometime(memories, year) {
  const monthBuckets = new Map();
  const sometime = [];

  for (const memory of memories || []) {
    const precision = memory?.datePrecision || 'day';
    if (precision === 'year') {
      sometime.push(memory);
      continue;
    }
    const month = calendarMonthOf(memory?.date);
    if (month == null) continue;
    if (!monthBuckets.has(month)) monthBuckets.set(month, []);
    monthBuckets.get(month).push(memory);
  }

  const groups = [...monthBuckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([month, items]) => ({ key: month, label: monthName(month), items }));

  if (sometime.length > 0) {
    groups.push({ key: 'sometime', label: timelineSometimeInYearText(year), items: sometime });
  }

  return groups;
}

/**
 * 033 T009: one highlight row's own date, at its stored precision, the year always shown --
 * ported in semantics from the web's own `formatMomentDate` (`lifelineUtils.js`, `includeYear:
 * true`, which every Timeline highlights-list caller there uses: `MomentRow`'s own opt-in,
 * `TripRow`, and the declared-life-event row), read by regex, never a `Date`, for the same
 * reason this file's own header gives. Used by `MomentRow.js`/`TripRow.js`/`LifeEventRow.js`
 * (T009) for a highlight's own "when" line.
 *
 * <p>
 * A missing precision defaults to `'day'`, the same stored-date contract
 * `groupByMonthWithSometime` already applies. Day precision renders with the short month name
 * ("14 Apr 2019"), month precision with the full one ("June 2019") -- the same two forms the
 * prototype shows, and the same two the web's own function produces.
 * </p>
 *
 * @param {string} dateValue `YYYY-MM-DD`, or an ISO instant whose date part is used.
 * @param {string} [datePrecision] `'year'|'month'|'day'`.
 * @returns {string} empty for anything that is not a usable date -- never a guess.
 */
export function formatMomentDate(dateValue, datePrecision) {
  if (typeof dateValue !== 'string') return '';
  const match = dateValue.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  const [, year, month, day] = match;
  const precision = datePrecision || 'day';

  if (precision === 'year') return year;
  if (precision === 'month') {
    const full = monthName(month);
    return full ? `${full} ${year}` : '';
  }
  const short = monthNameShort(month);
  return short ? `${Number(day)} ${short} ${year}` : '';
}

/**
 * The left page's own "year mode" list (FR-011-equivalent on the web, 029 T026): each memory
 * highlight's own moment, and every trip highlight's `tripMembers`, in highlight order. A
 * declared life event -- neither a moment nor a trip -- has no media of its own and
 * contributes nothing.
 *
 * @param {Array<{kind?: string, moment?: object, event?: {type: string}, tripMembers?: Array}>} highlights
 * @returns {Array<object>} moments, in highlight order
 */
export function momentsFromHighlights(highlights) {
  const out = [];
  for (const highlight of highlights || []) {
    if (highlight.kind === 'moment' && highlight.moment) {
      out.push(highlight.moment);
    } else if (highlight.event?.type === 'trip' && Array.isArray(highlight.tripMembers)) {
      out.push(...highlight.tripMembers);
    }
  }
  return out;
}

/**
 * One media item for a photo carried on the older, stills-only `moment.photos` field --
 * never on `moment.media`, which already carries its own `kind`. Tolerates a bare string,
 * the same legacy shape the web's `toMediaItem` bridges (mobile has no media-item normaliser
 * of its own to share, so this is a small, local one rather than a borrowed name).
 */
function mediaFromPhoto(photo) {
  if (!photo) return null;
  if (typeof photo === 'string') return { url: photo, kind: 'photo' };
  return { ...photo, kind: 'photo' };
}

/** Photographs first, then video, then audio -- a gallery strip reads newest-kind-first the
 * same way the web's `LifelineMediaPage.jsx` orders it. */
const KIND_ORDER = { photo: 0, video: 1, audio: 2 };

/**
 * Everything a year has to show in its photo area, built from its moments (029 T025 /
 * `contracts/lifeline-year-fields.md` §3, carried over for this app's own gallery).
 *
 * <p>
 * Each moment's own `media` is preferred; a moment with no media falls back to its older
 * `photos` field, which only ever carried stills. Several of one moment's photos may each
 * have been taken somewhere else, so every gallery item keeps its own `location` -- the
 * media item's own stored place when it has one, the memory's `location` otherwise, `null`
 * when neither does.
 * </p>
 *
 * @param {Array<object>} moments
 * @param {(moment: object) => object|null} [authorOf] only needed where several people's
 *   memories are mixed into one gallery; omitted elsewhere.
 * @returns {Array<object>} gallery items, sorted photo/video/audio across the whole gallery
 *   (not grouped by kind within each moment)
 */
export function galleryItemsFromMoments(moments, authorOf) {
  const items = [];

  for (const moment of moments || []) {
    const media = moment?.media?.length
      ? moment.media
      : (moment?.photos || []).map(mediaFromPhoto).filter(Boolean);

    for (const item of media) {
      if (!item) continue;
      const location = item.location || moment.location || null;
      items.push({
        id: item.id,
        url: item.url,
        thumbnailUrl: item.thumbnailUrl,
        displayUrl: item.displayUrl,
        localPath: item.localPath,
        unresolved: item.unresolved,
        originalUrl: item.originalUrl,
        kind: item.kind || 'photo',
        durationSeconds: item.durationSeconds ?? null,
        caption: moment.title || moment.text || '',
        date: moment.date,
        datePrecision: moment.datePrecision || 'day',
        location,
        entryId: moment.entryId,
        author: authorOf ? authorOf(moment) || null : null,
      });
    }
  }

  return items.sort((a, b) => (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9));
}

/**
 * One map pin per distinct coordinate among the gallery's own items (used later by
 * `YearMap.js`, T021) -- never one per moment, since one moment's several photos may each
 * carry their own stored place. An item whose place has no point at all (private to this
 * viewer, or simply absent) contributes nothing to plot, though its place name may still
 * appear on the item's own caption elsewhere.
 *
 * @param {Array<{location: {lat: number, lng: number, name?: string, isApproximate?: boolean}|null}>} gallery
 * @returns {Array<{key: string, lat: number, lng: number, name: string, approximate: boolean}>}
 */
export function mapPinsFromGallery(gallery) {
  const byKey = new Map();

  for (const item of gallery || []) {
    const loc = item?.location;
    if (!loc || typeof loc.lat !== 'number' || typeof loc.lng !== 'number') continue;

    const key = `${loc.lat},${loc.lng}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        lat: loc.lat,
        lng: loc.lng,
        name: loc.name || '',
        approximate: Boolean(loc.isApproximate),
      });
    }
  }

  return [...byKey.values()];
}
