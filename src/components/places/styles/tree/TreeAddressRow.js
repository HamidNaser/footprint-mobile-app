/**
 * 082 T008 -- one address of the Tree style, indented 38.
 *
 * Closed: a compact row with a 1pt edge -- photo, pin + name, "N memories", circles, and its own
 * chevron (the arrow) that opens it. Open: a two-shade card -- the outer card (border, soft
 * shadow) holds the same row with "N memories • N people" and an up chevron, then the inner,
 * lighter years box (TreeYears). The arrow only opens and closes; the rest of the row opens the
 * detail view as today (FR-010). Pictures come from the app's PlacePicture, in placesTree's
 * order; like Classic's cards, a row only loads its picture while near the screen (ViewportTile).
 */
import React, { memo, useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PlacePicture from '../../PlacePicture';
import IWasHereIndicator from '../../IWasHereIndicator';
import { ViewportTile } from '../../../media/ViewportLists';
import TreeCircles from './TreeCircles';
import TreeYears from './TreeYears';
import { INDENT, treeLook } from './treeLook';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const ARROW_SLOP = { left: 6, right: 6, top: 0, bottom: 0 };

function TreeAddressRow({ node, open, look, onPlacePress, onTogglePlaceOpen, onYearPress, onRowLayout }) {
  const { c, s } = treeLook(look);
  const { place, count = 0, years = [], photos = [], contributors = { people: [], total: 0 } } = node;
  const id = place.id;
  const rowKey = node.key;
  const onLayout = useCallback((e) => onRowLayout(rowKey, e), [onRowLayout, rowKey]);
  const onPress = useCallback(() => onPlacePress(place), [onPlacePress, place]);
  const onArrow = useCallback(() => onTogglePlaceOpen(id), [onTogglePlaceOpen, id]);
  const memories = plural(count, 'memory', 'memories');
  const people = plural(contributors.total || 0, 'person', 'people');

  const main = (
    <Pressable
      testID={`tree-place-${id}`}
      style={s.main}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${memories}, ${people}`}
    >
      <View style={s.photoWrap}>
        <PlacePicture testID={`tree-photo-${id}`} items={photos} style={s.photo} />
        {place.iWasHere ? (
          <View style={s.iWasHere}>
            <IWasHereIndicator iWasHere size="small" />
          </View>
        ) : null}
      </View>
      <View style={s.addressText}>
        <View style={s.nameLine}>
          <Ionicons name="location-outline" size={13} color={c.dotTree} style={s.pin} />
          <Text testID={`tree-name-${id}`} style={[s.addressName, { color: c.text }]}>{place.name}</Text>
        </View>
        {/* "• N people" is written only on the open card (design 5.1); a closed row says it aloud. */}
        <Text style={[s.count, { color: c.textSecondary }]}>{open ? `${memories} • ${people}` : memories}</Text>
      </View>
      <TreeCircles
        testID={`tree-circles-${id}`}
        people={contributors.people}
        look={look}
        ring={open ? c.cardFrom : c.addressRow}
      />
    </Pressable>
  );

  const arrow = (
    <Pressable
      testID={`tree-arrow-${id}`}
      style={s.arrow}
      hitSlop={ARROW_SLOP}
      onPress={onArrow}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={open ? `Close ${place.name}` : `Open ${place.name}`}
    >
      <Ionicons name={open ? 'chevron-up-outline' : 'chevron-forward-outline'} size={18} color={c.text} />
    </Pressable>
  );

  return (
    <View testID="tree-row-address" style={[s.addressWrap, { marginLeft: INDENT.address }]} onLayout={onLayout}>
      <ViewportTile>
        {open ? (
          <View testID={`tree-card-${id}`} style={s.card}>
            <View style={s.head}>
              {main}
              {arrow}
            </View>
            {years.length ? <TreeYears place={place} years={years} look={look} onYearPress={onYearPress} /> : null}
          </View>
        ) : (
          <View style={s.closed}>
            {main}
            {arrow}
          </View>
        )}
      </ViewportTile>
    </View>
  );
}

export default memo(TreeAddressRow);
