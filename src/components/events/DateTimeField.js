/**
 * DateTimeField — the event form's day field.
 *
 * Reuses the app's existing `CalendarPickerModal` for the date. The event form asks for a day
 * only, never a time (FR-003, US2 Acceptance Scenario 1): 100 T005 removed the time field and its
 * stepper sheet, which used to sit beside this one.
 *
 * Props:
 *   value: Date            — current value
 *   onChange: (Date) => {} — called with the chosen day, as a plain local-midnight Date (there
 *                            is no time-of-day left to preserve)
 *   accent?: string        — theme color
 */

import React, { memo, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CalendarPickerModal } from '../journal';
import { formatEventDate } from '../../data/eventsData';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

const parseDate = (value) => {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

const DateTimeField = memo(({ value, onChange, accent: accentProp }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const accent = accentProp ?? palette.primary;
  const date = parseDate(value);
  const [showCalendar, setShowCalendar] = useState(false);

  const handleSelectDate = useCallback(
    (picked) => {
      // CalendarPickerModal (native and web) always hands back a *local* Date for the chosen
      // day -- the platform picker's value on native, `new Date(y, m, d)` on web, `new Date()`
      // from Today. Read local parts, never UTC. There is no time field any more, so the
      // result is a plain local-midnight Date for the chosen day.
      const p = picked instanceof Date ? picked : new Date(picked);
      onChange?.(new Date(p.getFullYear(), p.getMonth(), p.getDate()));
      setShowCalendar(false);
    },
    [onChange]
  );

  return (
    <View>
      <TouchableOpacity style={styles.field} onPress={() => setShowCalendar(true)}>
        <Ionicons name="calendar-outline" size={18} color={accent} />
        <Text style={styles.fieldText}>{formatEventDate(date)}</Text>
      </TouchableOpacity>

      <CalendarPickerModal
        visible={showCalendar}
        selectedDate={date}
        onSelectDate={handleSelectDate}
        onClose={() => setShowCalendar(false)}
        primaryColor={accent}
      />
    </View>
  );
});

DateTimeField.displayName = 'DateTimeField';

const useStyles = makeStyles((p) => ({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: p.surface,
    borderWidth: 1,
    borderColor: p.lineSlate,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  fieldText: {
    fontSize: 14,
    color: p.textSlate,
    fontWeight: '500',
  },
}));

export default DateTimeField;
