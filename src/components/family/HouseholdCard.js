import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import FaceRow from './FaceRow';
import { peopleCount } from './households';
import { makeStyles } from '../../theme/makeStyles';

/**
 * 078 FR-003/FR-004: one household on Family Branch, in its own colour and tint.
 *
 * The top row -- up to five overlapped faces, the household's name and "N people" -- is always
 * shown, and tapping it opens or closes the card. That tap only calls `onToggle`: it never selects
 * anyone. Whether the card is open is the caller's (screen-only) state; `children` is what an open
 * card shows, and nothing of it is drawn while closed.
 */
const HouseholdCard = memo(({ household, open, onToggle, children }) => {
  const styles = useStyles();
  const { name, people, colour, tint, writing } = household;
  const count = peopleCount(people.length);
  return (
    <View testID="household-card" style={[styles.card, { backgroundColor: tint, borderColor: colour }]}>
      <TouchableOpacity
        testID="household-toggle"
        style={styles.toggle}
        onPress={() => onToggle?.(household.key)}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${count}`}
        accessibilityState={{ expanded: !!open }}
        activeOpacity={0.7}
      >
        <FaceRow people={people} colour={colour} />
        <View style={styles.title}>
          <Text style={[styles.name, { color: writing }]}>{name}</Text>
          <Text style={styles.count}>{count}</Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={writing} />
      </TouchableOpacity>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
});

HouseholdCard.displayName = 'HouseholdCard';

const useStyles = makeStyles((p) => ({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: { flex: 1 },
  name: {
    fontSize: 15,
    fontWeight: '600',
  },
  count: {
    marginTop: 2,
    fontSize: 12,
    color: p.textMutedDeep, // FR-019: 4.5:1 on every tint, both looks
  },
  body: { marginTop: 10, gap: 4 },
}));

export default HouseholdCard;
