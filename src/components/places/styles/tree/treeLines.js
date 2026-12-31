/**
 * 082 T008 -- where the Tree style's lines and dots go. Pure: rows + measured row positions in,
 * positions out (design-record 5.1 "Tree lines and dots").
 *
 * - Country -> state -> city: a 1.5pt line down from the parent, a rounded corner, into a solid
 *   8pt dot beside the middle of the child row. A country has no dot: its line starts under it.
 * - The state-to-city line starts at the state's dot.
 * - From a group's dot one vertical line runs down beside its own addresses, to the middle of the
 *   last one, with no branches.
 * - "No location" and "Still being placed" get none. A missing level joins the nearest parent.
 * Everything is in the list's coordinates (the rows' onLayout y / height).
 */
import { INDENT, PAD_X, COUNTRY_LINE_X, DOT_GAP, DOT, LINE, CORNER_OVERRUN } from './treeLook';

/** Which wrapper a row is drawn in: 'country' | 'state' | 'city' | 'tail' | 'address'. */
export const rowLevel = (row) => {
  if (row.kind !== 'group') return 'address';
  if (row.node.isTail) return 'tail';
  const t = row.node.type;
  return t === 'country' || t === 'state' || t === 'city' ? t : 'tail';
};

/**
 * The shape of the visible tree, from the rows alone (computed once per `rows`).
 * @returns {{groups: object[], parentOf: Map<string, object>, lastPlaceOf: Map<string, string>,
 *   needed: Set<string>}} `needed` the row keys whose position the lines depend on.
 */
export function treeStructure(rows) {
  const stack = []; // stack[depth] = the last group row at that depth
  const groups = [];
  const parentOf = new Map();
  const lastPlaceOf = new Map();
  for (const row of rows || []) {
    const parent = row.depth > 0 ? stack[row.depth - 1] : undefined;
    const drawnParent = parent && rowLevel(parent) !== 'tail' ? parent : undefined;
    if (row.kind === 'group') {
      stack.length = row.depth;
      stack[row.depth] = row;
      if (rowLevel(row) === 'tail') continue;
      groups.push(row);
      if (drawnParent) parentOf.set(row.key, drawnParent);
    } else if (drawnParent) {
      lastPlaceOf.set(drawnParent.key, row.key);
    }
  }
  const needed = new Set([...groups.map((g) => g.key), ...lastPlaceOf.values()]);
  return { groups, parentOf, lastPlaceOf, needed };
}

const centre = (r) => r.y + r.height / 2;
const dotX = (level) => PAD_X + INDENT[level] - DOT_GAP;
/** Where lines leave a group: under a country, from the dot of a state or city. */
const anchorX = (row) => (rowLevel(row) === 'country' ? PAD_X + COUNTRY_LINE_X : dotX(rowLevel(row)));
const anchorY = (row, r) => (rowLevel(row) === 'country' ? r.y + r.height : centre(r));

/**
 * @param {ReturnType<typeof treeStructure>} structure
 * @param {Map<string, {y:number,height:number}>} layouts measured rows by key
 * @returns {{dots: object[], corners: object[], placeLines: object[]}} each `{ key, left, top, ... }`
 */
export function treeGeometry(structure, layouts) {
  const dots = [];
  const corners = [];
  const placeLines = [];
  const rowByKey = new Map(structure.groups.map((g) => [g.key, g]));

  for (const g of structure.groups) {
    const r = layouts.get(g.key);
    if (!r) continue;
    const level = rowLevel(g);
    if (level !== 'country') dots.push({ key: g.key, left: dotX(level) - DOT / 2, top: centre(r) - DOT / 2 });
    const parent = structure.parentOf.get(g.key);
    const pr = parent && layouts.get(parent.key);
    if (pr) {
      const x1 = anchorX(parent);
      const y1 = anchorY(parent, pr);
      const y2 = centre(r);
      if (y2 > y1) {
        corners.push({
          key: g.key,
          left: x1 - LINE / 2,
          top: y1,
          width: Math.max(0, dotX(level) - x1) + CORNER_OVERRUN + LINE / 2,
          height: y2 - y1,
        });
      }
    }
  }

  for (const [groupKey, lastKey] of structure.lastPlaceOf) {
    const g = rowByKey.get(groupKey);
    const r = g && layouts.get(groupKey);
    if (!r) continue;
    const top = anchorY(g, r);
    const last = layouts.get(lastKey);
    placeLines.push({
      key: groupKey,
      left: anchorX(g) - LINE / 2,
      top,
      height: last ? Math.max(0, centre(last) - top) : 0,
    });
  }
  return { dots, corners, placeLines };
}

/**
 * The calendar line and its dots inside one years box (year rows' own coordinates).
 * @param {Array<{y:number,height:number}|undefined>} rects in drawn order
 * @returns {{line: {top:number,height:number}|null, dots: Array<{n:number, top:number}>}}
 */
export function yearGeometry(rects, dotSize) {
  if (rects.length < 2 || rects.some((r) => !r)) return { line: null, dots: [] };
  const cs = rects.map(centre);
  const dots = [];
  for (let n = 0; n < cs.length - 1; n += 1) dots.push({ n, top: (cs[n] + cs[n + 1]) / 2 - dotSize / 2 });
  return { line: { top: cs[0], height: cs[cs.length - 1] - cs[0] }, dots };
}
