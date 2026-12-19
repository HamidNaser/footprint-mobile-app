/**
 * HomeEventLine -- an event on Home as one line: icon, title, civil date, no time (028 FR-008,
 * research R6). Tapping opens the existing `EventCard` in place below the line; tapping again
 * closes it. `EventCard` has no Delete, Edit or Share of its own (those live in
 * `EventDetailScreen`), and it is passed no `onPress`, so opening never navigates there.
 */

import React, { memo, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import EventCard from '../events/EventCard';
import { eventMarkText } from '../events/eventMark';
import { EVENT_MARK_CANCELLED } from '../events/eventWording';
import { formatPeriodDate } from '../../utils/periodDate';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

/**
 * The event's civil day, read from the first ten characters as a string -- never through
 * `new Date(...)`, which would move a late-evening event to another day.
 */
const civilDayText = (date) =>
  typeof date === 'string' ? formatPeriodDate(date.slice(0, 10), 'day') : '';

const HomeEventLine = memo(({ event }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const [open, setOpen] = useState(false);
  const mark = eventMarkText(event);
  const toggle = useCallback(() => setOpen((value) => !value), []);

  return (
    <View>
      <TouchableOpacity
        style={styles.line}
        onPress={toggle}
        activeOpacity={0.7}
        testID="home-event-line"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Ionicons name="calendar-outline" size={18} color={palette.textSlateMuted} />
        <Text style={styles.title} numberOfLines={1}>
          {event?.title || 'Untitled event'}
        </Text>
        {!!mark && (
          <Text testID="event-mark" style={[styles.mark, mark === EVENT_MARK_CANCELLED && styles.markCancelled]}>
            {mark}
          </Text>
        )}
        <Text style={styles.date}>{civilDayText(event?.date)}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={palette.iconSlateFaint} />
      </TouchableOpacity>
      {open && (
        <View testID="home-event-card">
          <EventCard event={event} />
        </View>
      )}
    </View>
  );
});

HomeEventLine.displayName = 'HomeEventLine';

const useStyles = makeStyles((p) => ({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: p.textSlate,
  },
  mark: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: '700',
    color: p.onPrimary,
    backgroundColor: p.primary,
  },
  markCancelled: { backgroundColor: p.dangerStrong },
  date: {
    fontSize: 12,
    color: p.textSlateMuted,
  },
}));

export default HomeEventLine;
