/**
 * The Places tree: country > state > city > place, with the faces and counts for the
 * selected button (Everyone / Family / Friends).
 *
 * Pure, so the screen only renders it. The rules mirror the website's placeTree.js, so the
 * same account shows the same numbers on both (FR-022). A missing level is skipped. After every
 * country come two tail headings, each only when it holds a place: "Still being placed" (status
 * 'pending'), then "No location" (status 'none', or no country and no status, as an older Hub
 * sends). A place with a country is always grouped by it, whatever its status says.
 */

const PENDING_KEY = 'pending';
const PENDING_LABEL = 'Still being placed';
const NONE_KEY = 'none';
const NONE_LABEL = 'No location';

// The relation a button lets through, besides 'self' which is always shown.
const BUTTON_RELATION = { family: 'family', friends: 'friend' };

const isShown = (person, button) => {
  const relations = person.relations || [];
  const wanted = BUTTON_RELATION[button];
  // 'everyone', and any unknown button, lets everyone through.
  if (relations.includes('self') || !wanted) return true;
  return relations.includes(wanted);
};

/**
 * One year of one place, as the selected button sees it.
 * @returns {{year:number, faces:string[], count:number, people:Array}|null}
 *   null when nobody is shown (the year is dropped, FR-009a).
 */
export const yearView = (year, button) => {
  const shown = (year.people || []).filter((p) => isShown(p, button));
  if (shown.length === 0) return null;
  // Viewer first, then server order (the sort is stable).
  const ordered = [
    ...shown.filter((p) => (p.relations || []).includes('self')),
    ...shown.filter((p) => !(p.relations || []).includes('self')),
  ];
  return {
    year: year.year,
    faces: ordered.map((p) => p.avatar).filter(Boolean),
    count: shown.reduce((sum, p) => sum + (p.memoryCount || 0), 0),
    people: ordered,
  };
};

const nodeName = (node) => (node.kind === 'place' ? node.place.name || '' : node.name);

const order = (nodes) =>
  [...nodes].sort((a, b) => b.count - a.count || nodeName(a).localeCompare(nodeName(b)));

const finish = (group) => {
  group.children = order(group.children.map((c) => (c.kind === 'group' ? finish(c) : c)));
  group.count = group.children.reduce((sum, c) => sum + c.count, 0);
  return group;
};

const matches = (place, needle) =>
  (place.name || '').toLowerCase().includes(needle) ||
  (place.subtitle || '').toLowerCase().includes(needle);

/**
 * @param {Array} places adapted places (adaptPlace in PlacesApi)
 * @param {{button?: 'everyone'|'family'|'friends', search?: string}} options
 * @returns {{children: Array}} the top level: countries, then Still being placed, then No location
 */
export const buildPlacesTree = (places, { button = 'everyone', search = '' } = {}) => {
  const needle = (search || '').trim().toLowerCase();
  const roots = new Map();

  // Groups are held in a Map keyed by their full path key; children are attached as made.
  const groupAt = (siblings, key, name, level, isTail) => {
    let node = siblings.get(key);
    if (!node) {
      node = { kind: 'group', key, name, level, isTail, count: 0, children: [], lookup: new Map() };
      siblings.set(key, node);
    }
    return node;
  };

  for (const place of places || []) {
    if (needle && !matches(place, needle)) continue;

    const years = (place.years || []).map((y) => yearView(y, button)).filter(Boolean);
    const node = {
      kind: 'place',
      key: `p:${place.id}`,
      place,
      years,
      count: years.reduce((sum, y) => sum + y.count, 0),
    };

    const geo = place.geography;
    const countryId = geo && (geo.countryCode || geo.country);
    let parent;
    if (!countryId) {
      parent = place.status === 'pending'
        ? groupAt(roots, PENDING_KEY, PENDING_LABEL, 0, true)
        : groupAt(roots, NONE_KEY, NONE_LABEL, 0, true);
    } else {
      let key = `c:${countryId}`;
      parent = groupAt(roots, key, geo.country || geo.countryCode, 0, false);
      // The country heading keeps its code, for the flag; the first place that has one supplies it.
      if (geo.countryCode && !parent.countryCode) parent.countryCode = geo.countryCode;
      let level = 1;
      if (geo.region) {
        key = `${key}/r:${geo.region}`;
        parent = groupAt(parent.lookup, key, geo.region, level++, false);
      }
      if (geo.city) {
        key = `${key}/t:${geo.city}`;
        parent = groupAt(parent.lookup, key, geo.city, level, false);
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
  const groups = [...roots.values()].map((g) => finish(attach(g)));
  const top = order(groups.filter((g) => !g.isTail));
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
