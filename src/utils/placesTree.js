/**
 * The Places tree: country > state > city > place, with the faces and counts for the
 * selected button (Everyone / Family / Friends).
 *
 * Pure, so the screen only renders it. The rules mirror the website's placeTree.js, so the
 * same account shows the same numbers on both (FR-022). A missing level is skipped. After every
 * country come two tail headings, each only when it holds a place: "Still being placed" (status
 * 'pending'), then "No location" (status 'none', or no country and no status, as an older Hub
 * sends). A place with a country is always grouped by it, whatever its status says.
 *
 * 077 adds, still pure: each group's pictures (flag, seal, city crop, faded banner, or a bundled
 * drawing; never a letter), each place's contributors and photo for the button, year rows that
 * count only people who shared a memory, search over country / state / city names, and three
 * sort orders. Under Family or Friends a level with no visible memory is left out entirely.
 */
import { countryFlag } from './countryFlag';

const PENDING_KEY = 'pending';
const PENDING_LABEL = 'Still being placed';
const NONE_KEY = 'none';
const NONE_LABEL = 'No location';

// The relation a button lets through, besides 'self' which is always shown.
const BUTTON_RELATION = { family: 'family', friends: 'friend' };
const CHIPS = ['everyone', 'family', 'friends'];

/** The sort orders, default first: Most memories, Recently visited, A to Z (FR-016). */
export const SORTS = ['memories', 'recent', 'name'];
const DEFAULT_SORT = SORTS[0];
const validSort = (s) => (SORTS.includes(s) ? s : DEFAULT_SORT);

// Bundled drawings a place can show by kind (R7); anything else is the generic drawing.
const PLACE_DRAWINGS = new Set(['house', 'park', 'shop', 'building']);

const isShown = (person, button) => {
  const relations = person.relations || [];
  const wanted = BUTTON_RELATION[button];
  // 'everyone', and any unknown button, lets everyone through.
  if (relations.includes('self') || !wanted) return true;
  return relations.includes(wanted);
};

// A contributor: shared at least one memory (relatives from the family tree come with 0, R2),
// and is let through by the button.
const isContributor = (person, button) => (person.memoryCount || 0) > 0 && isShown(person, button);

const isViewer = (person) => (person.relations || []).includes('self');

/**
 * One year of one place, as the selected button sees it: one year row (077).
 * @returns {{year:number, faces:string[], count:number, people:Array}|null}
 *   null when no visible contributor shared a memory that year (the year is dropped).
 */
export const yearView = (year, button) => {
  const shown = (year.people || []).filter((p) => isContributor(p, button));
  if (shown.length === 0) return null;
  // Viewer first, then server order (the sort is stable).
  const ordered = [...shown.filter(isViewer), ...shown.filter((p) => !isViewer(p))];
  return {
    year: year.year,
    faces: ordered.map((p) => p.avatar).filter(Boolean),
    count: shown.reduce((sum, p) => sum + (p.memoryCount || 0), 0),
    people: ordered,
  };
};

/**
 * The people who shared memories at a place, for a button (FR-008, FR-009, FR-011).
 * Summed across years by userId, so a person counts once; ranked by memory count, the viewer
 * first on a tie, then server order. `shown` is the first four, `total` the distinct count.
 * @returns {{shown: Array, total: number, people: Array}}
 */
export const contributorsOf = (place, button) => {
  const byId = new Map();
  for (const year of (place && place.years) || []) {
    for (const p of year.people || []) {
      if (!isContributor(p, button)) continue;
      let c = byId.get(p.userId);
      if (!c) {
        c = { userId: p.userId, name: p.name ?? null, avatar: p.avatar ?? null, relations: [], memoryCount: 0 };
        byId.set(p.userId, c);
      }
      c.memoryCount += p.memoryCount;
      if (c.name == null && p.name != null) c.name = p.name;
      if (c.avatar == null && p.avatar != null) c.avatar = p.avatar;
      for (const r of p.relations || []) if (!c.relations.includes(r)) c.relations.push(r);
    }
  }
  const people = [...byId.values()].sort(
    (a, b) => b.memoryCount - a.memoryCount || Number(isViewer(b)) - Number(isViewer(a)),
  );
  return { shown: people.slice(0, 4), total: people.length, people };
};

/**
 * 082 FR-011: the circles the Tree and Cards styles draw (Classic keeps contributorsOf's four).
 * People with no memory there are not visitors (a relative's birth year comes with 0) and are
 * dropped, the viewer goes first, the others keep the order given (today's ranking), and at most
 * `max` are shown; `extra` is how many more ("+N"; 0 for one, two or three people).
 * @param {Array} people contributorsOf(...).people or a yearView's `people`
 * @returns {{shown: Array, extra: number}}
 */
export const visibleCircles = (people, { max = 3 } = {}) => {
  const present = (people || []).filter((p) => (p.memoryCount || 0) > 0);
  const ordered = [...present.filter(isViewer), ...present.filter((p) => !isViewer(p))];
  return { shown: ordered.slice(0, max), extra: Math.max(0, ordered.length - max) };
};

/** 082: year rows newest first (a copy; the input is left as it is). */
export const newestFirst = (years) => [...(years || [])].sort((a, b) => b.year - a.year);

// ---- Approved pictures (data-model PlacePicture: kind, key, role; keys compare without case) ----

const norm = (s) => String(s).trim().toLowerCase();
const pictureKey = (kind, key, role) => `${norm(kind)}|${norm(key)}|${norm(role)}`;

const indexPictures = (pictures) => {
  if (pictures instanceof Map) return pictures;
  const index = new Map();
  for (const p of pictures || []) {
    if (!p || !p.kind || p.key == null || !p.role || !(p.imageUrl || p.thumbnailUrl)) continue;
    const k = pictureKey(p.kind, p.key, p.role);
    if (!index.has(k)) index.set(k, p);
  }
  return index;
};

const lookup = (index, kind, key, role) => (key == null ? null : index.get(pictureKey(kind, key, role)) || null);

// Small things (left pictures, place photos) use the thumbnail; the faded banner the wide image.
const small = (p) => ({ type: 'picture', role: p.role, url: p.thumbnailUrl || p.imageUrl, picture: p });
const wide = (p) => ({ type: 'picture', role: p.role, url: p.imageUrl || p.thumbnailUrl, picture: p });
const drawing = (name) => ({ type: 'drawing', drawing: name });

/**
 * A group's pictures (FR-003, FR-017, FR-018, FR-018a). `left` is an ordered fallback list whose
 * last item never needs the network (a flag or a drawing, FR-024); `right` is the faded banner,
 * or null for the plain row tint.
 */
const groupPictures = (group, index) => {
  const banner = lookup(index, group.type, group.pictureKey, 'banner');
  const right = banner ? wide(banner) : null;
  if (group.type === 'country') {
    const flag = countryFlag(group.countryCode);
    return { left: flag ? [{ type: 'flag', countryCode: group.countryCode, flag }] : [drawing('generic')], right };
  }
  if (group.type === 'state') {
    const seal = lookup(index, 'state', group.pictureKey, 'seal');
    return { left: [...(seal ? [small(seal)] : []), drawing('state')], right };
  }
  if (group.type === 'city') {
    // FR-018a: the left is a small crop of the same wide photo when no separate crop is approved.
    const crop = lookup(index, 'city', group.pictureKey, 'crop') || banner;
    return { left: [...(crop ? [small(crop)] : []), drawing('city')], right };
  }
  return { left: [drawing('generic')], right: null };
};

/**
 * A place's photo for a button, as an ordered fallback list (FR-012, FR-019, FR-024): the cover
 * for that button only (never another button's), then the approved venue picture, then a drawing
 * of the place's kind (generic when the kind is unknown). The last item is always a drawing.
 */
export const placePhotos = (place, button, pictures) => {
  const index = indexPictures(pictures);
  const photos = [];
  const cover = CHIPS.includes(button) && place.covers ? place.covers[button] : null;
  if (cover) photos.push({ type: 'cover', url: cover });
  const venue = lookup(index, 'venue', place.id, 'venue');
  if (venue) photos.push(small(venue));
  const kind = place.kind ? norm(place.kind) : null;
  photos.push(drawing(PLACE_DRAWINGS.has(kind) ? kind : 'generic'));
  return photos;
};

// ---- Sorting ----

const nodeName = (node) => (node.kind === 'place' ? node.place.name || '' : node.name);
const byMemories = (a, b) => b.count - a.count || nodeName(a).localeCompare(nodeName(b));
const COMPARE = {
  memories: byMemories,
  name: (a, b) => nodeName(a).localeCompare(nodeName(b), undefined, { sensitivity: 'base' }) || byMemories(a, b),
  // Latest visible year, then (Everyone only) the exact last visit, then the default order.
  recent: (a, b) => b.recent.year - a.recent.year || b.recent.at - a.recent.at || byMemories(a, b),
};

const NEVER = { year: -Infinity, at: -Infinity };
const later = (a, b) => (b.year > a.year || (b.year === a.year && b.at > a.at) ? b : a);

const placeRecent = (place, years, button) => {
  const year = years.reduce((max, y) => Math.max(max, y.year), -Infinity);
  // lastVisited covers every visible memory, so it only breaks ties under Everyone; under
  // Family or Friends it could reflect a visit the button hides.
  const ms = !BUTTON_RELATION[button] && place.lastVisited ? Date.parse(place.lastVisited) : NaN;
  return { year, at: Number.isNaN(ms) ? -Infinity : ms };
};

const order = (nodes, sort) => [...nodes].sort(COMPARE[sort]);

const finish = (group, sort, index) => {
  group.children = group.children.map((c) => (c.kind === 'group' ? finish(c, sort, index) : c));
  // 079: one sort for the panel, applied at every level -- a city's places included.
  group.children = order(group.children, sort);
  group.count = group.children.reduce((sum, c) => sum + c.count, 0);
  group.placeCount = group.children.reduce((sum, c) => sum + (c.kind === 'place' ? 1 : c.placeCount), 0);
  group.cityCount = group.children.filter((c) => c.kind === 'group' && c.type === 'city').length;
  group.recent = group.children.reduce((r, c) => later(r, c.recent), NEVER);
  group.pictures = groupPictures(group, index);
  delete group.pictureKey;
  return group;
};

// Today's matching (name and address), plus the country, state and city names (FR-015). A
// place's groups are exactly its geography, so a matching group keeps everything under it and
// a matching place keeps its parents.
const matches = (place, needle) => {
  const geo = place.geography || {};
  return [place.name, place.subtitle, geo.country, geo.region, geo.city].some((s) =>
    (s || '').toLowerCase().includes(needle),
  );
};

/**
 * @param {Array} places adapted places (adaptPlace in PlacesApi)
 * @param {{button?: 'everyone'|'family'|'friends', search?: string, pictures?: Array,
 *   sort?: 'memories'|'recent'|'name'}} options
 *   `pictures` the approved place pictures (getPlacesWithPictures); `sort` is the panel's one
 *   sort and orders every level: countries, states, cities and the places inside them (079).
 * @returns {{children: Array}} the top level: countries, then Still being placed, then No location
 */
export const buildPlacesTree = (
  places,
  { button = 'everyone', search = '', pictures = [], sort } = {},
) => {
  const needle = (search || '').trim().toLowerCase();
  const panelSort = validSort(sort);
  const index = indexPictures(pictures);
  const roots = new Map();

  // Groups are held in a Map keyed by their full path key; children are attached as made.
  const groupAt = (siblings, key, name, level, isTail, type, pictureKey) => {
    let node = siblings.get(key);
    if (!node) {
      node = { kind: 'group', key, name, level, isTail, type, pictureKey, count: 0, children: [], lookup: new Map() };
      siblings.set(key, node);
    }
    return node;
  };

  for (const place of places || []) {
    if (needle && !matches(place, needle)) continue;

    const years = (place.years || []).map((y) => yearView(y, button)).filter(Boolean);
    const count = years.reduce((sum, y) => sum + y.count, 0);
    // Under Family or Friends, a place with no visible memory is hidden (and so are its
    // levels when nothing else remains, FR-011).
    if (BUTTON_RELATION[button] && count === 0) continue;
    const photos = placePhotos(place, button, index);
    const node = {
      kind: 'place',
      key: `p:${place.id}`,
      place,
      years,
      count,
      contributors: contributorsOf(place, button),
      photos,
      photo: photos[0],
      recent: placeRecent(place, years, button),
    };

    const geo = place.geography;
    const countryId = geo && (geo.countryCode || geo.country);
    let parent;
    if (!countryId) {
      parent = place.status === 'pending'
        ? groupAt(roots, PENDING_KEY, PENDING_LABEL, 0, true, 'pending', null)
        : groupAt(roots, NONE_KEY, NONE_LABEL, 0, true, 'none', null);
    } else {
      // Picture keys (data-model): country `US`, state `US/<region>`, city `US/<region>/<city>`,
      // or `US/<city>` when there is no state level. Without a country code there are none.
      const code = geo.countryCode || null;
      let key = `c:${countryId}`;
      let picKey = code;
      parent = groupAt(roots, key, geo.country || geo.countryCode, 0, false, 'country', picKey);
      // The country heading keeps its code, for the flag; the first place that has one supplies it.
      if (geo.countryCode && !parent.countryCode) parent.countryCode = geo.countryCode;
      let level = 1;
      if (geo.region) {
        key = `${key}/r:${geo.region}`;
        picKey = code && `${picKey}/${geo.region}`;
        parent = groupAt(parent.lookup, key, geo.region, level++, false, 'state', picKey);
      }
      if (geo.city) {
        key = `${key}/t:${geo.city}`;
        picKey = code && `${picKey}/${geo.city}`;
        parent = groupAt(parent.lookup, key, geo.city, level, false, 'city', picKey);
      }
    }
    parent.children.push(node);
  }

  // Turn each lookup into children, then sum and order bottom-up.
  const attach = (group) => {
    for (const child of group.lookup.values()) group.children.push(attach(child));
    delete group.lookup;
    return group;
  };
  const groups = [...roots.values()].map((g) => finish(attach(g), panelSort, index));
  const top = order(groups.filter((g) => !g.isTail), panelSort);
  const tail = [PENDING_KEY, NONE_KEY].map((k) => groups.find((g) => g.key === k)).filter(Boolean);
  return { children: [...top, ...tail] };
};

/**
 * The flat, ordered list of rows the screen draws.
 *
 * Each row is `{ key, kind, depth, node }`: `key` and `kind` ('group' | 'place') copied from the
 * node, `depth` 0 for the top level, and `node` the original tree node, untouched (the screen
 * memoises the tree, so nodes are never mutated or copied). A group's children are listed when
 * `searching` (every heading opens) or when its key is in `openKeys`.
 */
export const visibleRows = (tree, openKeys, { searching = false } = {}) => {
  const rows = [];
  const walk = (nodes, depth) => {
    for (const node of nodes) {
      rows.push({ key: node.key, kind: node.kind, depth, node });
      if (node.kind === 'group' && (searching || openKeys.has(node.key))) {
        walk(node.children, depth + 1);
      }
    }
  };
  walk(tree.children, 0);
  return rows;
};

/**
 * 079 FR-003: the visible rows (visibleRows) with each open city's own places gathered into one
 * tray row, `{ kind: 'tray', key, parentKey, depth, places }`, so they are drawn together in one
 * soft tray. Group rows pass through unchanged, in order.
 *
 * A place's parent is the group row one level above it (a stack of the last group seen at each
 * depth): buildPlacesTree lists a group's own places beside its child groups, so a place with a
 * state but no city sits under the state, between its cities. Only a city's places go in a tray
 * (as on the web, where the tray is a class on a city's children); a place under a state, a
 * country or a tail group stays a flat `place` row, never in a city's tray.
 */
export function groupPlaceRuns(rows) {
  const out = [];
  const groupAt = []; // groupAt[depth] = the last group row seen at that depth
  rows.forEach((row) => {
    if (row.kind === 'group') {
      groupAt.length = row.depth;
      groupAt[row.depth] = row;
      out.push(row);
      return;
    }
    const parent = row.depth > 0 ? groupAt[row.depth - 1] : undefined;
    if (!parent || parent.node.type !== 'city') {
      out.push(row);
      return;
    }
    const last = out[out.length - 1];
    if (last && last.kind === 'tray' && last.parentKey === parent.key && last.depth === row.depth) {
      last.places.push(row);
      return;
    }
    out.push({ kind: 'tray', key: `tray:${parent.key}`, parentKey: parent.key, depth: row.depth, places: [row] });
  });
  return out;
}

/**
 * The keys of the headings above the first place in tree order (country > state > city, or as
 * many levels as that place has), so the screen can open that path on its first load (077 US1
 * scenario 1; the web's PlacesPage.openPathTo). Empty when the tree holds no place.
 */
export const firstPlacePath = (tree) => {
  const walk = (nodes, path) => {
    for (const node of nodes) {
      if (node.kind === 'place') return path;
      const found = walk(node.children, [...path, node.key]);
      if (found) return found;
    }
    return null;
  };
  return walk(tree.children, []) || [];
};

/**
 * The subset of `openKeys` whose heading still exists anywhere in `tree`. Returns the SAME Set
 * instance when nothing was dropped, so setting it as React state causes no re-render.
 * Prune against the full (unsearched) tree, or a search would forget what the viewer had open.
 */
export const pruneOpenKeys = (openKeys, tree) => {
  const present = new Set();
  const collect = (nodes) => {
    for (const node of nodes) {
      if (node.kind === 'group') {
        present.add(node.key);
        collect(node.children);
      }
    }
  };
  collect(tree.children);
  const kept = [...openKeys].filter((k) => present.has(k));
  return kept.length === openKeys.size ? openKeys : new Set(kept);
};
