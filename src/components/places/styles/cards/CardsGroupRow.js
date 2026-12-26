/**
 * 082 T010 (FR-014, FR-017, design record 5.2): a country / state / city row of the Cards style --
 * a bordered row with its picture (country: the flag emoji in a circle; state: the approved
 * picture, else the app's state drawing, round; city: the approved photo, else the city drawing,
 * 46 x 44), the name (wrapping, never cut off), its count line, and the round chevron (down closed,
 * up open). No indent and no side marks. Tapping it only opens or closes it; while searching the
 * groups are drawn open and are not tappable.
 *
 * Count lines as today (groupCountLine): a country "N memories • N places", a state
 * "• N cities"; a city does not count its places in Cards (the drawing's "40 memories").
 */
import React, { memo, useCallback } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PlacePicture from '../../PlacePicture';
import { groupCountLine } from '../../PlaceGroupHeader';
import { cardsLook } from './cardsLook';

const pictureStyle = (styles, type) => {
  if (type === 'city') return styles.cityPhoto;
  if (type === 'state') return styles.seal;
  return styles.flag;
};

function CardsGroupRow({ node, open, searching, onToggleGroup, themeName }) {
  const { colours, styles } = cardsLook(themeName);
  const { key, type, name, count, placeCount, cityCount, pictures } = node;
  const toggle = useCallback(() => onToggleGroup && onToggleGroup(key), [onToggleGroup, key]);
  const countLine = groupCountLine({ type, count, placeCount, cityCount });

  const body = (
    <>
      <View style={styles.picture}>
        <PlacePicture
          testID={`cards-group-picture-${key}`}
          items={(pictures && pictures.left) || []}
          style={pictureStyle(styles, type)}
          flagSize={34}
        />
      </View>
      <View style={styles.textColumn}>
        <Text style={[styles.groupName, { color: colours.text }]}>{name}</Text>
        <Text style={[styles.countLine, { color: colours.textSecondary }]}>{countLine}</Text>
      </View>
      <View style={styles.chevronZone}>
        <View style={styles.chevronCircle}>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colours.text} />
        </View>
      </View>
    </>
  );

  if (searching) {
    return (
      <View
        testID={`cards-group-${key}`}
        style={[styles.row, styles.groupPress]}
        accessibilityRole="header"
        accessibilityLabel={`${name}, ${countLine}`}
      >
        {body}
      </View>
    );
  }
  return (
    <TouchableOpacity
      testID={`cards-group-${key}`}
      style={[styles.row, styles.groupPress]}
      onPress={toggle}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ expanded: !!open }}
      accessibilityLabel={`${name}, ${countLine}`}
    >
      {body}
    </TouchableOpacity>
  );
}

export default memo(CardsGroupRow);
