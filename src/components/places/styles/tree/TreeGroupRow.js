/**
 * 082 T008 -- a country / state / city heading of the Tree style, or a tail heading ("Still being
 * placed", "No location"). Filled, no outline, compact (52 / 46 / 44 high). A country shows its
 * round flag (the app's flag emoji in a circle); a tail keeps the app's neutral drawing; a state
 * and a city draw no picture. Tapping only opens or closes it (FR-016).
 */
import React, { memo, useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PlacePicture from '../../PlacePicture';
import { INDENT, treeLook } from './treeLook';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** "N memories", plus "• N places" (country, city) or "• N cities" (state). */
export const treeCountLine = (node, level) => {
  let line = plural(node.count || 0, 'memory', 'memories');
  if ((level === 'country' || level === 'city') && node.placeCount != null) {
    line += ` • ${plural(node.placeCount, 'place', 'places')}`;
  }
  if (level === 'state' && node.cityCount > 0) line += ` • ${plural(node.cityCount, 'city', 'cities')}`;
  return line;
};

const MIN_HEIGHT = { country: 'groupCountry', state: 'groupState', city: 'groupCity', tail: 'groupCountry' };

function TreeGroupRow({ node, level, expanded, look, onToggle, onRowLayout }) {
  const { c, s } = treeLook(look);
  const key = node.key;
  const onLayout = useCallback((e) => onRowLayout(key, e), [onRowLayout, key]);
  const onPress = useCallback(() => onToggle(key), [onToggle, key]);
  const countLine = treeCountLine(node, level);
  const left = level === 'country' || level === 'tail' ? (node.pictures && node.pictures.left) || [] : [];

  return (
    <View
      testID={`tree-row-${level}`}
      style={[s.groupWrap, { marginLeft: INDENT[level] }]}
      onLayout={onLayout}
    >
      <Pressable
        testID={`tree-group-${key}`}
        style={[s.group, s[MIN_HEIGHT[level]]]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${node.name}, ${countLine}`}
      >
        {left.length ? <PlacePicture items={left} style={s.flag} flagSize={31} /> : null}
        <View style={s.groupText}>
          <Text testID={`tree-name-${key}`} style={[s.groupName, level === 'country' && s.countryName, { color: c.text }]}>
            {node.name}
          </Text>
          <Text style={[s.count, { color: c.textSecondary }]}>{countLine}</Text>
        </View>
        <View style={s.chevron}>
          <Ionicons name={expanded ? 'chevron-down-outline' : 'chevron-forward-outline'} size={18} color={c.text} />
        </View>
      </Pressable>
    </View>
  );
}

export default memo(TreeGroupRow);
