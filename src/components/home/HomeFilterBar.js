/**
 * HomeFilterBar -- For You · Suggestions · Following (028 FR-003). For You is the default.
 * 068 T038 (US3, FR-013): the Suggestions tab's waiting count (`suggestionsCount`) is no longer
 * folded into the visible label ("Suggestions 3") -- it is drawn with a red `NotificationBadge`,
 * same family as the Journal header's photos icon (`JournalScreen.js`, 068 T030), and none at 0
 * or when the count cannot be read. `suggestionsCount ?? 0` is what stops a `null`/`undefined`
 * count falling through to `NotificationBadge`'s own unrelated `unreadNotificationCount` default
 * -- `NotificationBadge` itself hides at count <= 0. The number still reaches a screen reader,
 * via an explicit `accessibilityLabel` built by `suggestionsAccessibilityLabel`.
 * `onChange(view)` is called with 'foryou' | 'suggestions' | 'following'.
 */

import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { makeStyles } from '../../theme/makeStyles';
import { HOME_VIEW_LABELS } from './homeScreenWording';
import { suggestionsChipLabel, suggestionsAccessibilityLabel } from '../requests/requestsWording';
import { NotificationBadge } from '../common/NotificationBadge';

const VIEWS = ['foryou', 'suggestions', 'following'];

const HomeFilterBar = memo(({ value = 'foryou', onChange, suggestionsCount }) => {
  const styles = useStyles();
  return (
    <View style={styles.bar}>
      {VIEWS.map((view) => {
        const selected = view === value;
        const isSuggestions = view === 'suggestions';
        return (
          <TouchableOpacity
            key={view}
            style={styles.item}
            onPress={() => onChange?.(view)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={
              isSuggestions
                ? suggestionsAccessibilityLabel(HOME_VIEW_LABELS[view], suggestionsCount)
                : undefined
            }
            testID={`home-view-${view}`}
          >
            {isSuggestions ? (
              <View style={styles.suggestionsLabelWrap}>
                <Text style={[styles.label, selected && styles.labelSelected]}>
                  {suggestionsChipLabel(HOME_VIEW_LABELS[view])}
                </Text>
                <NotificationBadge
                  size="small"
                  count={suggestionsCount ?? 0}
                  style={styles.suggestionsBadge}
                />
              </View>
            ) : (
              <Text style={[styles.label, selected && styles.labelSelected]}>
                {HOME_VIEW_LABELS[view]}
              </Text>
            )}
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
  // Wraps the plain "Suggestions" label so the red NotificationBadge (position: absolute) has a
  // positioned ancestor to sit against, top-right of the word, same as the prototype's tab badge.
  suggestionsLabelWrap: { position: 'relative' },
  suggestionsBadge: { top: -6, right: -10 },
  underline: { height: 2, alignSelf: 'stretch', marginTop: 4, backgroundColor: p.accent },
}));

export default HomeFilterBar;
