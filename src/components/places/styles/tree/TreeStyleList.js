/**
 * 082 T008 -- the Tree style's list (US3, FR-013; design-record 5.1 and section 7).
 *
 * Receives PlacesStyleListProps (see ../registry.js) and only draws: the rows are drawn exactly
 * in the order of `rows` (the sort and search are already applied), groups open when their key
 * is in `openKeys` or while `searching`, addresses open when their id is in `openPlaceIds`.
 *
 * Every row is a direct child of the list, so their onLayout positions share the list's
 * coordinates; the tree lines and dots are absolute siblings drawn from those positions
 * (treeLines.js), lines at zIndex 1 and dots at zIndex 2 so a dot always covers its line.
 *
 * Performance (2,000 places): the list sits in the screen's own scroll view (it does not scroll
 * itself, as the contract says, like Classic); rows are memoised with stable callbacks; positions
 * are kept in a ref and only the rows the lines depend on (headings, and each heading's last
 * address) cause a re-render when they move.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import TreeGroupRow from './TreeGroupRow';
import TreeAddressRow from './TreeAddressRow';
import { treeLook, lookOf } from './treeLook';
import { rowLevel, treeGeometry, treeStructure } from './treeLines';

export default function TreeStyleList(props) {
  const { rows = [], openKeys, searching = false, openPlaceIds, themeName } = props;
  const look = lookOf(themeName);
  const { s } = treeLook(look);

  // Stable callbacks that always call the latest props, so memoised rows never re-render for them.
  const latest = useRef(props);
  latest.current = props;
  const onToggle = useCallback((key) => latest.current.onToggleGroup?.(key), []);
  const onTogglePlaceOpen = useCallback((id) => latest.current.onTogglePlaceOpen?.(id), []);
  const onPlacePress = useCallback((place) => latest.current.onPlacePress?.(place), []);
  const onYearPress = useCallback((place, year) => latest.current.onYearPress?.(place, year), []);

  const structure = useMemo(() => treeStructure(rows), [rows]);
  const neededRef = useRef(structure.needed);
  neededRef.current = structure.needed;
  const layoutsRef = useRef(new Map());
  const [, setVersion] = useState(0);
  const onRowLayout = useCallback((key, e) => {
    const { y, height } = e.nativeEvent.layout;
    const old = layoutsRef.current.get(key);
    if (old && old.y === y && old.height === height) return;
    layoutsRef.current.set(key, { y, height });
    if (neededRef.current.has(key)) setVersion((v) => v + 1);
  }, []);

  const geo = treeGeometry(structure, layoutsRef.current);

  return (
    <View testID="tree-list" style={s.list}>
      {rows.map((row) => (row.kind === 'group' ? (
        <TreeGroupRow
          key={row.key}
          node={row.node}
          level={rowLevel(row)}
          expanded={searching || !!(openKeys && openKeys.has(row.key))}
          look={look}
          onToggle={onToggle}
          onRowLayout={onRowLayout}
        />
      ) : (
        <TreeAddressRow
          key={row.key}
          node={row.node}
          open={!!(openPlaceIds && openPlaceIds.has(row.node.place.id))}
          look={look}
          onPlacePress={onPlacePress}
          onTogglePlaceOpen={onTogglePlaceOpen}
          onYearPress={onYearPress}
          onRowLayout={onRowLayout}
        />
      )))}
      {geo.corners.map((l) => (
        <View
          key={`l:${l.key}`}
          testID={`tree-line-${l.key}`}
          pointerEvents="none"
          style={[s.corner, { left: l.left, top: l.top, width: l.width, height: l.height }]}
        />
      ))}
      {geo.placeLines.map((l) => (
        <View
          key={`p:${l.key}`}
          testID={`tree-line-places-${l.key}`}
          pointerEvents="none"
          style={[s.line, { left: l.left, top: l.top, height: l.height }]}
        />
      ))}
      {geo.dots.map((d) => (
        <View
          key={`d:${d.key}`}
          testID={`tree-dot-${d.key}`}
          pointerEvents="none"
          style={[s.dot, { left: d.left, top: d.top }]}
        />
      ))}
    </View>
  );
}
