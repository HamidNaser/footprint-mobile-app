/**
 * DateTimeField — a two-part date & time picker used by the event form.
 *
 * Reuses the app's existing `CalendarPickerModal` for the date, and a lightweight
 * stepper modal for the time.
 *
 * Props:
 *   value: Date            — current value
 *   onChange: (Date) => {} — called with the merged date+time
 *   accent?: string        — theme color
 */

import React, { memo, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CalendarPickerModal } from '../journal';
import { formatEventDate, formatEventTime } from '../../data/eventsData';
import { hour12Of, isPmHour, stepHour, stepMinute, toggleAmPmHour } from '../../utils/timeOfDay';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

const parseDate = (value) => {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

const Stepper = memo(({ label, onUp, onDown, children }) => {
  const styles = useStyles();
  const { palette } = useLook();
  return (
  <View style={styles.stepper}>
    <TouchableOpacity style={styles.stepBtn} onPress={onUp}>
      <Ionicons name="chevron-up" size={22} color={palette.textSlateSecondary} />
    </TouchableOpacity>
    <Text style={styles.stepValue}>{children}</Text>
    <TouchableOpacity style={styles.stepBtn} onPress={onDown}>
      <Ionicons name="chevron-down" size={22} color={palette.textSlateSecondary} />
    </TouchableOpacity>
    <Text style={styles.stepLabel}>{label}</Text>
  </View>
  );
});
Stepper.displayName = 'TimeStepper';

const DateTimeField = memo(({ value, onChange, accent: accentProp }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const accent = accentProp ?? palette.primary;
  const date = parseDate(value);
  const [showCalendar, setShowCalendar] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [draft, setDraft] = useState(date);

  const openTime = useCallback(() => {
    setDraft(parseDate(value));
    setShowTime(true);
  }, [value]);

  const handleSelectDate = useCallback(
    (picked) => {
      // CalendarPickerModal passes a Date built from a 'YYYY-MM-DD' string
      // (UTC midnight); read UTC parts to avoid a timezone off-by-one, and
      // keep the existing time-of-day.
      const p = picked instanceof Date ? picked : new Date(picked);
      const next = new Date(date);
      next.setFullYear(p.getUTCFullYear(), p.getUTCMonth(), p.getUTCDate());
      onChange?.(next);
      setShowCalendar(false);
    },
    [date, onChange]
  );

  // ---- Time stepper helpers ----
  // 067 T025: the arithmetic itself now lives in `utils/timeOfDay.js`, shared with
  // `CalendarSheetBody.js`'s own time stepper -- this component still owns the `Date`, reading
  // `getHours()`/`getMinutes()` in and writing them back out with `setHours()` around it.
  const hour12 = hour12Of(draft.getHours());
  const isPm = isPmHour(draft.getHours());
  const minutes = draft.getMinutes();

  const bump = (mutator) => {
    const next = new Date(draft);
    mutator(next);
    setDraft(next);
  };

  const changeHour = (delta) => bump((d) => d.setHours(stepHour(d.getHours(), delta)));
  const changeMinute = (delta) =>
    bump((d) => {
      const { hour, minute } = stepMinute(d.getHours(), d.getMinutes(), delta);
      d.setHours(hour, minute);
    });
  const toggleAmPm = () => bump((d) => d.setHours(toggleAmPmHour(d.getHours())));

  const confirmTime = () => {
    onChange?.(draft);
    setShowTime(false);
  };

  return (
    <View>
      <View style={styles.row}>
        <TouchableOpacity style={styles.field} onPress={() => setShowCalendar(true)}>
          <Ionicons name="calendar-outline" size={18} color={accent} />
          <Text style={styles.fieldText}>{formatEventDate(date)}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.field} onPress={openTime}>
          <Ionicons name="time-outline" size={18} color={accent} />
          <Text style={styles.fieldText}>{formatEventTime(date)}</Text>
        </TouchableOpacity>
      </View>

      <CalendarPickerModal
        visible={showCalendar}
        selectedDate={date}
        onSelectDate={handleSelectDate}
        onClose={() => setShowCalendar(false)}
        primaryColor={accent}
      />

      <Modal visible={showTime} transparent animationType="fade" onRequestClose={() => setShowTime(false)}>
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setShowTime(false)}
        >
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Pick a time</Text>
            <View style={styles.steppers}>
              <Stepper
                label="Hour"
                onUp={() => changeHour(1)}
                onDown={() => changeHour(-1)}
              >
                {String(hour12).padStart(2, '0')}
              </Stepper>
              <Text style={styles.colon}>:</Text>
              <Stepper
                label="Min"
                onUp={() => changeMinute(1)}
                onDown={() => changeMinute(-1)}
              >
                {String(minutes).padStart(2, '0')}
              </Stepper>
              <TouchableOpacity style={styles.ampm} onPress={toggleAmPm}>
                <Text style={[styles.ampmText, { color: accent }]}>{isPm ? 'PM' : 'AM'}</Text>
                <Ionicons name="swap-vertical" size={16} color={accent} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={[styles.confirmBtn, { backgroundColor: accent }]} onPress={confirmTime}>
              <Text style={styles.confirmText}>Set time</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
});

DateTimeField.displayName = 'DateTimeField';

const useStyles = makeStyles((p) => ({
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  field: {
    flex: 1,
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
  overlay: {
    flex: 1,
    backgroundColor: p.overlayLight,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  sheet: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: p.surface,
    borderRadius: 20,
    padding: 20,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: p.textSlate,
    textAlign: 'center',
    marginBottom: 16,
  },
  steppers: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 20,
  },
  stepper: {
    alignItems: 'center',
  },
  stepBtn: {
    padding: 4,
  },
  stepValue: {
    fontSize: 30,
    fontWeight: '700',
    color: p.textSlate,
    fontVariant: ['tabular-nums'],
  },
  stepLabel: {
    fontSize: 11,
    color: p.textEventMuted,
    marginTop: 2,
  },
  colon: {
    fontSize: 30,
    fontWeight: '700',
    color: p.textSlate,
    marginBottom: 18,
  },
  ampm: {
    marginLeft: 8,
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: p.fillSlateOnPanel,
  },
  ampmText: {
    fontSize: 16,
    fontWeight: '700',
  },
  confirmBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  confirmText: {
    color: p.onPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
}));

export default DateTimeField;
