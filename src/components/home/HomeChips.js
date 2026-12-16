/**
 * HomeChips -- All · Family · Friends · ★ Favorites (028 FR-001). `value` is the chosen chip;
 * `onChange(chip)` is called with 'all' | 'family' | 'friends' | 'favorites'.
 */

import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { HOME_CHIP_LABELS } from './homeScreenWording';
import { makeStyles } from '../../theme/makeStyles';

const CHIPS = ['all', 'family', 'friends', 'favorites'];

const HomeChips = memo(({ value = 'all', onChange }) => {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      {CHIPS.map((chip) => {
        const selected = chip === value;
        return (
          <TouchableOpacity
            key={chip}
            style={[styles.chip, selected && styles.chipSelected]}
            onPress={() => onChange?.(chip)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            testID={`home-chip-${chip}`}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>
              {HOME_CHIP_LABELS[chip]}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
});

HomeChips.displayName = 'HomeChips';

const useStyles = makeStyles((p) => ({
  row: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: p.background },
  chipSelected: { backgroundColor: p.accent },
  label: { fontSize: 14, fontWeight: '600', color: p.textLabelSecondary },
  labelSelected: { color: p.onPrimary },
}));

export default HomeChips;
