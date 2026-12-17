/**
 * PlaceGroupHeader -- a country / state / city heading row in the Places tree.
 * Shows an open/closed marker, the name and the memory count; tapping toggles it.
 */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles } from '../../theme/makeStyles';
import { countryFlag } from '../../utils/countryFlag';
import { usePlacesColours, usePlacesStyles, placesColours } from './placesTheme';

const LEVEL_STYLES = [
  { fontSize: 18, fontWeight: '700', inset: 0 }, // country
  { fontSize: 16, fontWeight: '600', inset: 6 }, // state
  { fontSize: 15, fontWeight: '500', inset: 12 }, // city
];

export default function PlaceGroupHeader({ name, count, level = 0, expanded = false, onPress, testID, countryCode }) {
  const { PRIMARY_TEXT } = usePlacesColours();
  const styles = useStyles();
  const placesStyles = usePlacesStyles();
  const lv = LEVEL_STYLES[Math.min(Math.max(level, 0), LEVEL_STYLES.length - 1)];
  const label = `${name}, ${count} ${count === 1 ? 'memory' : 'memories'}`;
  const flag = countryFlag(countryCode);
  const body = (
    <>
      <View style={styles.marker}>
        <Ionicons name={expanded ? 'chevron-down' : 'chevron-forward'} size={16} color={PRIMARY_TEXT} />
      </View>
      {flag ? (
        <Text
          style={[styles.flag, { fontSize: lv.fontSize }]}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {flag}
        </Text>
      ) : null}
      <Text style={[styles.name, { fontSize: lv.fontSize, fontWeight: lv.fontWeight }]} numberOfLines={1}>
        {name}
      </Text>
      <View style={placesStyles.memoryBadge}>
        <Text style={placesStyles.memoryBadgeText}>{count}</Text>
      </View>
    </>
  );
  const rowStyle = [styles.row, { paddingLeft: lv.inset }];

  // Nothing listens (a search is active): a plain header, as CalendarListHeading's day rows are --
  // no button role and no expanded state, since there is nothing to open or close.
  if (!onPress) {
    return (
      <View testID={testID} accessibilityRole="header" accessibilityLabel={label} style={rowStyle}>
        {body}
      </View>
    );
  }

  return (
    <TouchableOpacity
      testID={testID}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={label}
      style={rowStyle}
    >
      {body}
    </TouchableOpacity>
  );
}

const useStyles = makeStyles((p) => {
  const { TEXT_COLOR, BORDER_COLOR } = placesColours(p);
  return {
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingRight: 4,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_COLOR,
  },
  marker: { width: 22 },
  flag: { marginRight: 6, color: TEXT_COLOR },
  name: { flex: 1, color: TEXT_COLOR },
  };
});
