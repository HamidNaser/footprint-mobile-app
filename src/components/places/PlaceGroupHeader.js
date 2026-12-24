/**
 * PlaceGroupHeader -- a country / state / city heading row in the Places tree.
 *
 * 079 (FR-002): a slim text row -- the name, a labelled count ("N memories • N places" for a
 * country, "• N cities" for a state, as 077 FR-003) and the open/close arrow. A country shows its
 * small round flag; a state, a city and the tail groups draw no picture, and no faded landmark is
 * drawn on the right. The pictures 077 approved stay stored and placesTree still hands them over in
 * `pictures` (`{ left, right }`); only the flag among them is drawn. Without `pictures`, a known
 * `countryCode` still draws the flag. Each level is indented under its parent. Tapping the row only
 * opens or closes it; it never selects a place (FR-006).
 */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles } from '../../theme/makeStyles';
import { countryFlag } from '../../utils/countryFlag';
import { usePlacesColours, placesColours } from './placesTheme';
import PlacePicture from './PlacePicture';

// 077 T044 (FR-030): softer weights than before (country 700 -> 600, state and city 600 -> 500).
const LEVEL_STYLES = [
  { fontSize: 17, fontWeight: '600', inset: 0 }, // country
  { fontSize: 16, fontWeight: '500', inset: 10 }, // state
  { fontSize: 15, fontWeight: '500', inset: 20 }, // city
];

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** "N memories", plus "• N places" on a country and "• N cities" on a state (FR-003). */
export const groupCountLine = ({ type, count, placeCount, cityCount }) => {
  let line = plural(count, 'memory', 'memories');
  if (type === 'country' && placeCount != null) line += ` • ${plural(placeCount, 'place', 'places')}`;
  if (type === 'state' && cityCount > 0) line += ` • ${plural(cityCount, 'city', 'cities')}`;
  return line;
};

export default function PlaceGroupHeader({
  name, count, level = 0, expanded = false, onPress, testID, countryCode,
  type, pictures, placeCount, cityCount,
}) {
  const { PRIMARY_TEXT } = usePlacesColours();
  const styles = useStyles();
  const lvIndex = Math.min(Math.max(level, 0), LEVEL_STYLES.length - 1);
  const lv = LEVEL_STYLES[lvIndex];
  const label = `${name}, ${count} ${count === 1 ? 'memory' : 'memories'}`;

  // 079 (FR-002): the flag is the only picture a group row draws.
  let left;
  if (pictures) {
    left = (pictures.left || []).filter((item) => item && item.type === 'flag');
  } else {
    const flag = countryFlag(countryCode);
    left = flag ? [{ type: 'flag', countryCode, flag }] : [];
  }

  const body = (
    <>
      {left.length ? (
        <View testID={testID ? `${testID}-left` : undefined} style={styles.left}>
          <PlacePicture items={left} style={styles.leftRound} flagSize={38} />
        </View>
      ) : null}
      <View style={styles.textColumn}>
        <Text style={[styles.name, { fontSize: lv.fontSize, fontWeight: lv.fontWeight }]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.countLine}>{groupCountLine({ type, count, placeCount, cityCount })}</Text>
      </View>
      {/* The arrow sits on a plate of the row's own tint. */}
      <View testID={testID ? `${testID}-marker` : undefined} style={[styles.marker, styles[`level${lvIndex}`]]}>
        <Ionicons name={expanded ? 'chevron-down' : 'chevron-forward'} size={18} color={PRIMARY_TEXT} />
      </View>
    </>
  );
  const rowStyle = [styles.row, styles[`level${lvIndex}`], { marginLeft: lv.inset }];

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
  const { TEXT_COLOR, TEXT_MUTED } = placesColours(p);
  return {
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingVertical: 8,
    paddingLeft: 8,
    paddingRight: 4,
    borderRadius: 14,
    overflow: 'hidden',
  },
  // Each level is tinted under its parent (FR-004). 077 T044 (FR-030): the rows are flat (no
  // border) and the tint softens level by level, all from the look palette (FR-029).
  level0: { backgroundColor: p.primaryTint },
  level1: { backgroundColor: p.primaryTintSoft },
  level2: { backgroundColor: p.selectedTint },
  left: { marginRight: 10 },
  leftRound: { width: 44, height: 44, borderRadius: 22 },
  textColumn: { flex: 1 },
  name: { color: TEXT_COLOR },
  countLine: { fontSize: 12, color: TEXT_MUTED, marginTop: 2 },
  marker: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  };
});
