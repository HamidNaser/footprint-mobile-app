/**
 * HomeFilterBar -- For You · Suggestions · Following (028 FR-003). For You is the default;
 * 039 T041: `suggestionsCount` (waiting items) is shown on Suggestions; none at 0 or unknown.
 * `onChange(view)` is called with 'foryou' | 'suggestions' | 'following'.
 */

import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { makeStyles } from '../../theme/makeStyles';
import { HOME_VIEW_LABELS } from './homeScreenWording';
import { suggestionsChipLabel } from '../requests/requestsWording';

const VIEWS = ['foryou', 'suggestions', 'following'];

const HomeFilterBar = memo(({ value = 'foryou', onChange, suggestionsCount }) => {
  const styles = useStyles();
  return (
    <View style={styles.bar}>
      {VIEWS.map((view) => {
        const selected = view === value;
        return (
          <TouchableOpacity
            key={view}
            style={styles.item}
            onPress={() => onChange?.(view)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            testID={`home-view-${view}`}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>
              {view === 'suggestions'
                ? suggestionsChipLabel(HOME_VIEW_LABELS[view], suggestionsCount)
                : HOME_VIEW_LABELS[view]}
            </Text>
            {selected && <View style={styles.underline} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
});

HomeFilterBar.displayName = 'HomeFilterBar';

const useStyles = makeStyles((p) => ({
  bar: { flexDirection: 'row', paddingHorizontal: 16, gap: 20 },
  item: { paddingVertical: 8, alignItems: 'center' },
  label: { fontSize: 15, fontWeight: '500', color: p.textMuted },
  labelSelected: { color: p.textStrong, fontWeight: '700' },
  underline: { height: 2, alignSelf: 'stretch', marginTop: 4, backgroundColor: p.accent },
}));

export default HomeFilterBar;
