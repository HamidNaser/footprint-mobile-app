/**
 * 082 T008 -- the inner years box of an open Tree address: one row per year, newest first
 * (calendar icon in a circle; the year in bold over "N memories"; the circles in an aligned
 * column; a right chevron; a thin divider from the text). A vertical line joins the calendar
 * circles with a solid 5pt dot halfway between each pair, both measured from the rows (onLayout,
 * the years box's own coordinates). The line sits under the rows, so the calendar circles hide
 * it; the dots carry a zIndex above it.
 */
import React, { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { newestFirst } from '../../../../utils/placesTree';
import TreeCircles from './TreeCircles';
import { YEAR_DOT, treeLook } from './treeLook';
import { yearGeometry } from './treeLines';

const memoriesLabel = (n) => `${n} ${n === 1 ? 'memory' : 'memories'}`;

const YearRow = memo(({ place, view, first, look, onYearPress, onYearLayout }) => {
  const { c, s } = treeLook(look);
  const onPress = useCallback(() => onYearPress(place, view), [onYearPress, place, view]);
  const onLayout = useCallback((e) => onYearLayout(view.year, e), [onYearLayout, view.year]);
  return (
    <Pressable
      testID={`tree-year-${place.id}-${view.year}`}
      style={s.yearRow}
      onPress={onPress}
      onLayout={onLayout}
      accessibilityRole="button"
      accessibilityLabel={`${view.year}, ${memoriesLabel(view.count)}`}
    >
      <View style={s.calColumn}>
        <View style={s.calCircle}>
          <Ionicons name="calendar-outline" size={13} color={c.dotTree} />
        </View>
      </View>
      <View style={[s.yearBody, !first && s.yearDivider]}>
        <View style={s.yearText}>
          <Text style={[s.year, { color: c.text }]}>{view.year}</Text>
          <Text style={[s.count, { color: c.textSecondary }]}>{memoriesLabel(view.count)}</Text>
        </View>
        <TreeCircles
          testID={`tree-year-circles-${place.id}-${view.year}`}
          people={view.people}
          look={look}
          ring={c.yearsBox}
          style={s.yearCircles}
        />
        <View style={s.yearChevron}>
          <Ionicons name="chevron-forward-outline" size={16} color={c.text} />
        </View>
      </View>
    </Pressable>
  );
});

function TreeYears({ place, years, look, onYearPress }) {
  const { s } = treeLook(look);
  const ordered = useMemo(() => newestFirst(years), [years]);
  const [rects, setRects] = useState(() => new Map());
  const onYearLayout = useCallback((year, e) => {
    const { y, height } = e.nativeEvent.layout;
    setRects((prev) => {
      const old = prev.get(year);
      if (old && old.y === y && old.height === height) return prev;
      const next = new Map(prev);
      next.set(year, { y, height });
      return next;
    });
  }, []);
  const geo = yearGeometry(ordered.map((v) => rects.get(v.year)), YEAR_DOT);

  return (
    <View testID={`tree-years-${place.id}`} style={s.years}>
      {geo.line ? (
        <View testID={`tree-year-line-${place.id}`} style={[s.yearLine, { top: geo.line.top, height: geo.line.height }]} />
      ) : null}
      {geo.dots.map((d) => (
        <View key={d.n} testID={`tree-year-dot-${place.id}-${d.n}`} style={[s.yearDot, { top: d.top }]} />
      ))}
      {ordered.map((view, i) => (
        <YearRow
          key={view.year}
          place={place}
          view={view}
          first={i === 0}
          look={look}
          onYearPress={onYearPress}
          onYearLayout={onYearLayout}
        />
      ))}
    </View>
  );
}

export default memo(TreeYears);
