/**
 * PlacesAudienceSwitch (077 T044) -- the Everyone / Family / Friends chips of the Places screen,
 * drawn as a soft segmented switch (FR-030): a soft tinted track and a white pill under the
 * selected chip. Only the look changed; a tap still just picks the chip (FR-014).
 *
 * Colours come only from the look palette (FR-029): the track is `placesTint`, the pill
 * `surface` (white on White; on Dark a panel that still shows on the tinted track), the selected label `primaryText`, the others `textSecondary`.
 *
 * The Places screen's own: the Timeline screen keeps its own mode switch (FR-027).
 */
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

// The filter tabs themselves -- real UI configuration, not invented data (moved here from
// PlacesScreen with the switch, 077 T044).
export const PLACE_FILTERS = [
  { id: 'everyone', label: 'Everyone', icon: 'globe-outline' },
  { id: 'family', label: 'Family', icon: 'heart-outline' },
  { id: 'friends', label: 'Friends', icon: 'people-outline' },
];

/** `compact`: the one-line Places top (082) -- text only, no outer padding, fills its slot. */
function PlacesAudienceSwitch({ value, onChange, compact = false }) {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <View style={compact ? styles.containerCompact : styles.container}>
      <View testID="places-audience-switch" style={styles.track} accessibilityRole="tablist">
        {PLACE_FILTERS.map((filter) => {
          const selected = value === filter.id;
          return (
            <TouchableOpacity
              key={filter.id}
              testID={`places-filter-${filter.id}`}
              style={[styles.option, compact && styles.optionCompact, selected && styles.optionSelected]}
              onPress={() => onChange(filter.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={filter.label}
            >
              {compact ? null : (
                <Ionicons name={filter.icon} size={15} color={selected ? palette.primaryText : palette.textSecondary} />
              )}
              <Text style={[styles.label, selected && styles.labelSelected]}>{filter.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default memo(PlacesAudienceSwitch);

const useStyles = makeStyles((p) => ({
  container: { backgroundColor: p.surface, paddingHorizontal: 16, paddingVertical: 8 },
  containerCompact: { backgroundColor: 'transparent' },
  track: {
    flexDirection: 'row',
    padding: 3,
    gap: 4,
    borderRadius: 999,
    backgroundColor: p.placesTint,
  },
  option: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    borderRadius: 999,
  },
  optionCompact: { minHeight: 38, paddingVertical: 0 },
  optionSelected: {
    backgroundColor: p.surface,
    shadowColor: p.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  label: { fontSize: 13, fontWeight: '500', color: p.textSecondary },
  labelSelected: { fontWeight: '600', color: p.primaryText },
}));
