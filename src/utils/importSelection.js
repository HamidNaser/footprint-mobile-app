// The chosen set for "Choose photos to import" (feature 080, data-model.md). Pure: no React, no expo.
//
// chosen = (union of every group's ids + singles) - unticked. Never stored, only derived.
// State objects are immutable: every operation returns a new state and shares what it did not
// change, so a store can hand them to useSyncExternalStore. Sets/Maps keep it linear for 10,000+ ids.

export function createSelection() {
  return { groups: new Map(), singles: new Set(), unticked: new Set() };
}

function heldByAnyGroup(sel, id, exceptGroupId) {
  for (const [gid, g] of sel.groups) {
    if (gid !== exceptGroupId && g.ids.has(id)) return true;
  }
  return false;
}

export function tick(sel, id) {
  if (sel.unticked.has(id)) {
    const unticked = new Set(sel.unticked);
    unticked.delete(id);
    // An untick made while a group collected may name an id no group ended up holding: then
    // only a single brings it back.
    if (heldByAnyGroup(sel, id) || sel.singles.has(id)) return { ...sel, unticked };
    const singles = new Set(sel.singles);
    singles.add(id);
    return { ...sel, unticked, singles };
  }
  if (sel.singles.has(id)) return sel;
  const singles = new Set(sel.singles);
  singles.add(id);
  return { ...sel, singles };
}

export function untick(sel, id) {
  let { singles, unticked } = sel;
  if (singles.has(id)) {
    singles = new Set(singles);
    singles.delete(id);
  }
  // While a group is still collecting, its page may yet bring this id: note the untick even
  // though no group holds the id now, or that page would re-tick it.
  if (!unticked.has(id) && (heldByAnyGroup(sel, id) || isCollecting(sel))) {
    unticked = new Set(unticked);
    unticked.add(id);
  }
  if (singles === sel.singles && unticked === sel.unticked) return sel;
  // A group still collecting must not re-tick this id when its page arrives: note the untick.
  let groups = sel.groups;
  for (const [gid, g] of sel.groups) {
    if (!g.loading) continue;
    if (groups === sel.groups) groups = new Map(sel.groups);
    groups.set(gid, { ...g, kept: new Set(g.kept).add(id) });
  }
  return { ...sel, singles, unticked, groups };
}

// Select all: the group is added at once, still collecting; ids arrive with addGroupIds, which
// re-ticks the ones unticked before the select (an untick made since is kept in group.kept).
export function selectGroup(sel, groupId, { kind, label, total }) {
  if (sel.groups.has(groupId)) return sel;
  const groups = new Map(sel.groups);
  groups.set(groupId, { kind, label, total, ids: new Set(), loading: true, kept: new Set() });
  return { ...sel, groups };
}

// One page of ids. Ignored if the group was unselected while the page was in flight.
export function addGroupIds(sel, groupId, pageIds) {
  const group = sel.groups.get(groupId);
  if (!group) return sel;
  const next = new Set(group.ids);
  let unticked = sel.unticked;
  for (const id of pageIds) {
    next.add(id);
    if (unticked.has(id) && !group.kept.has(id)) {
      if (unticked === sel.unticked) unticked = new Set(unticked);
      unticked.delete(id);
    }
  }
  if (next.size === group.ids.size && unticked === sel.unticked) return sel;
  const groups = new Map(sel.groups);
  groups.set(groupId, { ...group, ids: next });
  return { ...sel, groups, unticked };
}

export function finishGroup(sel, groupId) {
  const group = sel.groups.get(groupId);
  if (!group || !group.loading) return sel;
  const groups = new Map(sel.groups);
  groups.set(groupId, { ...group, loading: false });
  return { ...sel, groups };
}

// Drops the group, and from `unticked` the ids no remaining group holds.
// (Cancelling a collection still running is the caller's job.)
export function removeGroup(sel, groupId) {
  if (!sel.groups.has(groupId)) return sel;
  const groups = new Map(sel.groups);
  groups.delete(groupId);
  const rest = { ...sel, groups };
  let unticked = sel.unticked;
  if (unticked.size > 0) {
    unticked = new Set();
    for (const id of sel.unticked) if (heldByAnyGroup(rest, id)) unticked.add(id);
  }
  return { ...rest, unticked };
}

export function isGroupSelected(sel, groupId) {
  return sel.groups.has(groupId);
}

export function isChosen(sel, id) {
  if (sel.unticked.has(id)) return false;
  return sel.singles.has(id) || heldByAnyGroup(sel, id);
}

export function chosenIds(sel) {
  const out = new Set(sel.singles);
  for (const g of sel.groups.values()) for (const id of g.ids) out.add(id);
  for (const id of sel.unticked) out.delete(id);
  return [...out];
}

// Cached per state object: the screens read the count on every render.
const countCache = new WeakMap();
export function chosenCount(sel) {
  let n = countCache.get(sel);
  if (n === undefined) {
    n = chosenIds(sel).length;
    countCache.set(sel, n);
  }
  return n;
}

export function isCollecting(sel) {
  for (const g of sel.groups.values()) if (g.loading) return true;
  return false;
}

// Review's rows: each group with its chosen count (0 dropped), then the single photographs
// no group holds.
export function reviewRows(sel) {
  const groups = [];
  const held = new Set();
  for (const [id, g] of sel.groups) {
    let count = 0;
    for (const a of g.ids) {
      held.add(a);
      if (!sel.unticked.has(a)) count++;
    }
    if (count > 0) {
      groups.push({ id, kind: g.kind, label: g.label, count, total: g.total, loading: g.loading });
    }
  }
  let singles = 0;
  for (const a of sel.singles) if (!held.has(a) && !sel.unticked.has(a)) singles++;
  return { groups, singles, total: chosenCount(sel) };
}
