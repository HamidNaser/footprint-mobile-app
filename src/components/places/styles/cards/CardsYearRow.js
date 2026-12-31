/**
 * 082 T010 (design record 5.2, 7): one year row of an open Cards address, at least 45 tall --
 * the dot on one unbroken line, the year in a tinted chip, that year's circles (24, viewer first,
 * three then "+N"), the memories chip (picture icon and the NUMBER only, to fit the phone) and a
 * right chevron. Tapping it opens that year's memories, as today.
 */
import React, { memo, useCallback } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { memoriesLabel } from '../../PlaceCard';
import CardsCircles from './CardsCircles';
import { cardsLook } from './cardsLook';

function CardsYearRow({ place, view, first, last, onYearPress, themeName }) {
  const { colours, styles } = cardsLook(themeName);
  const id = place.id;
  const press = useCallback(() => onYearPress(place, view), [onYearPress, place, view]);
  return (
    <TouchableOpacity
      testID={`cards-year-${id}-${view.year}`}
      style={styles.yearRow}
      onPress={press}
      accessibilityRole="button"
      accessibilityLabel={`${view.year}, ${memoriesLabel(view.count)}`}
    >
      <View style={styles.rail}>
        {first && last ? null : (
          <View style={[styles.railPiece, first && styles.railFirst, last && styles.railLast]} />
        )}
        <View style={styles.railDot} />
      </View>
      <View style={[styles.yearBody, !first && styles.yearDivider]}>
        <View testID={`cards-year-chip-${id}-${view.year}`} style={styles.yearChip}>
          <Text style={[styles.yearChipText, { color: colours.text }]}>{String(view.year)}</Text>
        </View>
        <CardsCircles testID={`cards-year-faces-${id}-${view.year}`} people={view.people} themeName={themeName} />
        <View style={styles.yearSpacer} />
        <View testID={`cards-year-count-${id}-${view.year}`} style={styles.memoriesChip}>
          <Ionicons name="image-outline" size={14} color={colours.onMemoriesChip} />
          <Text style={[styles.memoriesChipText, { color: colours.onMemoriesChip }]}>{String(view.count)}</Text>
        </View>
        <View style={styles.yearChevron}>
          <Ionicons name="chevron-forward" size={16} color={colours.textSecondary} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default memo(CardsYearRow);
