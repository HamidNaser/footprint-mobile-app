/**
 * 086 T016: the To write tree (FR-024, FR-025, FR-030; 085 data-model.md *To write tree*; 085
 * contracts/server-api.md S2). Pure: the story backlog, as `getStoryBacklog` resolves it, and
 * today's civil date in; the tree out. Neutral: it is shared by every screen that shows the To
 * write list, and knows nothing about which one it is drawn on.
 *
 * <p>
 * Groups by geography (S2), never by the server's `places[]` groups: every memory in `places[]`
 * is flattened, so a nameless place known to be in Jordan is under Jordan, and two places in
 * Kansas are one Kansas. The rules are the website's (085 T017 `toWriteModel.js`), so the same
 * account shows the same tree on both:
 * </p>
 *
 * <ul>
 *   <li>Not skipped, country known (`countryCode` or `country`): country, then region, then the
 *       memory; with no region the memory sits directly under its country.</li>
 *   <li>Not skipped, no country: Unknown location. `skipped[]`: Skipped, whatever its country.</li>
 *   <li>Every level newest first by (`date`, `entryId`), compared as civil strings; a group takes
 *       its newest memory's place. Unknown location then Skipped come last, absent when empty.</li>
 *   <li>An older server without the S2 fields: geography reads as unknown (so everything is under
 *       Unknown location), `thumbnailUrls` as `thumbnailUrl ? [thumbnailUrl] : []`, and no
 *       `pictures` means no seals.</li>
 * </ul>
 *
 * <p>
 * <b>Words.</b> The tree returns ready strings for everything the spec words verbatim and that
 * depends only on the data -- the count lines, the memory's date and its "City · N photos" line,
 * and the two tail labels -- so the list only draws. The intro line ("Tap a memory to write its
 * story.") and every message belong to the list. Flags are left to the list too (`countryCode`
 * through `countryFlag`), as Places does.
 * </p>
 *
 * <p>
 * <b>Dates</b> (FR-025): "Sat, Nov 28" in today's year, "Sat, Nov 28, 2025" in another, "Aug 2025"
 * or "2025" for a rougher precision; never a time (today's phone list shows none). Read from the
 * string's own digits: no `Date` is made from a stored date, so the day cannot move with the
 * reader's time zone. `today` is injected as `YYYY-MM-DD`; with none, the year is always shown.
 * </p>
 *
 * Nodes:
 * <pre>
 *   country  { kind: 'country', key, label, countryCode, count, regionCount, countText, newest, children: (region|memory)[] }
 *   region   { kind: 'region', key, label, countryCode, count, countText, flag: picture|null, seal: picture|null, initials, sealKey, drawing: 'state', newest, children: memory[] }
 *   unknown  { kind: 'unknown', key: 'unknown', label: 'Unknown location', count, countText, newest, children: memory[] }
 *   skipped  { kind: 'skipped', key: 'skipped', label: 'Skipped', count, countText, newest, children: memory[] }
 *   memory   { kind: 'memory', key: entryId, entryId, memory, dateText, metaText, thumbnailUrls }
 * </pre>
 */

import { regionInitials } from './regionInitials';

export const UNKNOWN_LOCATION_LABEL = 'Unknown location';
export const SKIPPED_LABEL = 'Skipped';
/** FR-025: a memory with neither a city nor a place name. */
export const NO_PLACE_TEXT = 'No place saved';

const MAX_THUMBNAILS = 3;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CIVIL_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

const filled = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);

// ---- Dates (string work only) ----

function daysInMonth(year, month) {
  if (month !== 2) return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return leap ? 29 : 28;
}

/** Day of the week (0 = Sunday) of a proleptic Gregorian date, by Sakamoto's method. */
function weekday(year, month, day) {
  const offsets = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const y = month < 3 ? year - 1 : year;
  return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + offsets[month - 1] + day) % 7;
}

/**
 * Today's calendar day on this device, `YYYY-MM-DD`. A question about the present, so the one
 * place a clock is read; pass `now` to fix it.
 */
export function todayCivil(now = new Date()) {
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${mm}-${dd}`;
}

/**
 * FR-025: "Sat, Nov 28" (today's year), "Sat, Nov 28, 2025", "Aug 2025" or "2025"; no time.
 * A missing precision reads as a day, as everywhere else.
 *
 * @param {{date?: string, datePrecision?: string|null}} memory
 * @param {string} [today] `YYYY-MM-DD`; without it the year is always shown
 * @returns {string} empty when there is no usable date -- never a guess.
 */
export function formatToWriteDate(memory, today) {
  const date = memory && memory.date;
  const match = typeof date === 'string' ? CIVIL_DATE.exec(date.trim()) : null;
  if (!match) return '';

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return '';

  const precision = memory.datePrecision;
  if (precision === 'year') return match[1];
  if (precision === 'month') return `${MONTHS[month - 1]} ${match[1]}`;

  const text = `${WEEKDAYS[weekday(year, month, day)]}, ${MONTHS[month - 1]} ${day}`;
  const thisYear = typeof today === 'string' && today.slice(0, 4) === match[1];
  return thisYear ? text : `${text}, ${match[1]}`;
}

// ---- Memory words ----

/** "1 photo", "N photos". */
function photoCountText(count) {
  const n = Number.isFinite(count) && count > 0 ? count : 0;
  return n === 1 ? '1 photo' : `${n} photos`;
}

/** FR-024, FR-025: "City · N photos"; with no city the place name; with neither "No place saved". */
export function memoryMetaText(memory) {
  const m = memory || {};
  const place = filled(m.city) || filled(m.placeName) || NO_PLACE_TEXT;
  return `${place} · ${photoCountText(m.photoCount)}`;
}

/**
 * A backlog memory with the S2 fields always present: blank or missing geography is `null`, a
 * country code upper-case, and `thumbnailUrls` at most three (from `thumbnailUrl` on an older
 * server). Every other field is kept as sent; the input is not changed.
 */
export function normalizeBacklogMemory(memory) {
  const code = filled(memory.countryCode);
  const thumbnails = Array.isArray(memory.thumbnailUrls)
    ? memory.thumbnailUrls.filter((url) => typeof url === 'string' && url)
    : [memory.thumbnailUrl].filter((url) => typeof url === 'string' && url);
  return {
    ...memory,
    countryCode: code ? code.toUpperCase() : null,
    country: filled(memory.country),
    region: filled(memory.region),
    city: filled(memory.city),
    thumbnailUrls: thumbnails.slice(0, MAX_THUMBNAILS),
  };
}

// ---- Counts ----

const memoryCountText = (n) => (n === 1 ? '1 memory' : `${n} memories`);

const US_NAMES = new Set(['united states', 'united states of america']);
const isUnitedStates = (countryCode, country) => (countryCode
  ? countryCode === 'US'
  : US_NAMES.has(String(country || '').toLowerCase()));

/** FR-024: "N memories • M states" (United States) or "• M regions"; the second part only when M > 0. */
function countryCountText(count, regionCount, unitedStates) {
  const memories = memoryCountText(count);
  if (regionCount === 0) return memories;
  const noun = unitedStates ? 'state' : 'region';
  return `${memories} • ${regionCount} ${noun}${regionCount === 1 ? '' : 's'}`;
}

// ---- Ordering ----

/** Newest first: the later civil date, then the higher entry id; a missing date is the oldest. */
function compareNewest(a, b) {
  const da = typeof a.date === 'string' ? a.date : '';
  const db = typeof b.date === 'string' ? b.date : '';
  if (da !== db) return da < db ? 1 : -1;
  const ia = String(a.entryId ?? '');
  const ib = String(b.entryId ?? '');
  if (ia === ib) return 0;
  return ia < ib ? 1 : -1;
}

const newestOf = (node) => (node.kind === 'memory' ? node.memory : node.newest);
const byNewestNode = (a, b) => compareNewest(newestOf(a), newestOf(b));

/** Orders a group's children newest first and fills in its count and newest memory. */
function finishGroup(node, count) {
  node.children.sort(byNewestNode);
  node.count = count;
  node.newest = newestOf(node.children[0]);
  node.countText = memoryCountText(count);
  return node;
}

// ---- Pictures (seal, flag) ----

/**
 * Picture lookup by role, then `{countryCode}/{region}`, lower-case (S2). Only state pictures of
 * the roles `seal` and `flag` with an image are kept; other roles are ignored. The first picture
 * for a role and key wins, so a flag and a seal for one key are both kept.
 */
function indexPictures(pictures) {
  const byRole = { seal: new Map(), flag: new Map() };
  for (const pic of Array.isArray(pictures) ? pictures : []) {
    if (pic && pic.kind === 'state' && typeof pic.key === 'string' && (pic.thumbnailUrl || pic.imageUrl)) {
      const roleMap = Object.prototype.hasOwnProperty.call(byRole, pic.role) ? byRole[pic.role] : null;
      const key = pic.key.toLowerCase();
      if (roleMap && !roleMap.has(key)) roleMap.set(key, pic);
    }
  }
  return (role, key) => (key ? byRole[role].get(key) || null : null);
}

// ---- The tree ----

/**
 * @param {object|null|undefined} backlog the story backlog response
 * @param {{today?: string}} [options] today's civil date, `YYYY-MM-DD` (see {@link todayCivil})
 * @returns {Array} countries (newest first), then Unknown location, then Skipped (each only when non-empty)
 */
export function buildToWriteTree(backlog, { today } = {}) {
  const data = backlog || {};
  const pictureFor = indexPictures(data.pictures);
  const memoryNode = (raw) => {
    const memory = normalizeBacklogMemory(raw);
    return {
      kind: 'memory',
      key: memory.entryId,
      entryId: memory.entryId,
      memory,
      dateText: formatToWriteDate(memory, today),
      metaText: memoryMetaText(memory),
      thumbnailUrls: memory.thumbnailUrls,
    };
  };

  const countries = new Map();
  const unknown = [];

  for (const place of Array.isArray(data.places) ? data.places : []) {
    for (const raw of (place && Array.isArray(place.memories)) ? place.memories : []) {
      if (!raw) continue;
      const node = memoryNode(raw);
      const { memory } = node;
      const countryId = memory.countryCode || memory.country;
      if (!countryId) {
        unknown.push(node);
        continue;
      }

      let country = countries.get(countryId);
      if (!country) {
        country = {
          kind: 'country',
          key: `country:${countryId}`,
          label: memory.country || memory.countryCode,
          countryCode: memory.countryCode,
          children: [],
          regions: new Map(),
          count: 0,
        };
        countries.set(countryId, country);
      }
      country.count += 1;

      if (!memory.region) {
        country.children.push(node);
        continue;
      }
      let region = country.regions.get(memory.region);
      if (!region) {
        const sealKey = country.countryCode ? `${country.countryCode}/${memory.region}`.toLowerCase() : null;
        region = {
          kind: 'region',
          key: `${country.key}/region:${memory.region}`,
          label: memory.region,
          countryCode: country.countryCode,
          flag: pictureFor('flag', sealKey),
          seal: pictureFor('seal', sealKey),
          initials: regionInitials(country.countryCode, memory.region),
          sealKey,
          drawing: 'state',
          children: [],
        };
        country.regions.set(memory.region, region);
        country.children.push(region);
      }
      region.children.push(node);
    }
  }

  const tree = [...countries.values()].map((country) => {
    const { regions, ...node } = country;
    for (const region of regions.values()) finishGroup(region, region.children.length);
    finishGroup(node, country.count);
    node.regionCount = regions.size;
    node.countText = countryCountText(node.count, node.regionCount, isUnitedStates(node.countryCode, node.label));
    return node;
  }).sort(byNewestNode);

  if (unknown.length > 0) {
    tree.push(finishGroup(
      { kind: 'unknown', key: 'unknown', label: UNKNOWN_LOCATION_LABEL, children: unknown },
      unknown.length,
    ));
  }

  const skipped = (Array.isArray(data.skipped) ? data.skipped : []).filter(Boolean).map(memoryNode);
  if (skipped.length > 0) {
    tree.push(finishGroup({ kind: 'skipped', key: 'skipped', label: SKIPPED_LABEL, children: skipped }, skipped.length));
  }

  return tree;
}
