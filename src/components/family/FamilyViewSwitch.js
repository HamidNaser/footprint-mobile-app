/**
 * FamilyViewSwitch (078 T039, FR-011) -- the views the phone's Family has, Branch / List /
 * Everyone (no Tree on the phone), as a soft segmented switch at the top of the screen: a soft
 * tinted track and the selected view as a pill. A tap only picks the view, as the old tabs did.
 *
 * Family's own: the Places screen's audience switch is built around the Places filters and stays
 * untouched, and nothing here imports or names it (FR-016; placesLook.test.js scans for its name). Colours come only from the look palette: the track
 * is `primaryTint`, the pill `segmentActive` (white on White; on Dark a lifted panel that still
 * shows on the track), the selected word `text` (its icon `primaryText`), the others `textSecondary`.
 *
 * "Branch" is the word for what the phone called "Me" (the value stays 'me').
 */
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

export const FAMILY_VIEWS = Object.freeze([
  { id: 'me', label: 'Branch', icon: 'git-branch-outline' },
  { id: 'list', label: 'List', icon: 'list-outline' },
  { id: 'members', label: 'Everyone', icon: 'people-outline' },
]);

function FamilyViewSwitch({ value, onChange }) {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <View style={styles.container}>
      <View testID="family-view-switch" style={styles.track} accessibilityRole="tablist">
        {FAMILY_VIEWS.map((view) => {
          const selected = value === view.id;
          return (
            <TouchableOpacity
              key={view.id}
              testID={`family-view-${view.id}`}
              style={[styles.option, selected && styles.optionSelected]}
              onPress={() => onChange?.(view.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={view.label}
            >
              <Ionicons name={view.icon} size={15} color={selected ? palette.primaryText : palette.textSecondary} />
              <Text style={[styles.label, selected && styles.labelSelected]}>{view.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default memo(FamilyViewSwitch);

const useStyles = makeStyles((p) => ({
  // on the page itself: on Dark the tinted track would all but vanish on a panel (1.11:1)
  container: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  track: {
    flexDirection: 'row',
    padding: 3,
    gap: 4,
    borderRadius: 999,
    backgroundColor: p.primaryTint,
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
  optionSelected: {
    backgroundColor: p.segmentActive,
    shadowColor: p.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  label: { fontSize: 14, fontWeight: '500', color: p.textSecondary },
  // the look's own text: primaryText reads only 4.3:1 on the Dark pill
  labelSelected: { color: p.text, fontWeight: '600' },
}));
