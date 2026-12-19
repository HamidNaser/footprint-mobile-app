/**
 * RsvpBar — segmented RSVP control for guests (Going / Maybe / Can't go).
 * Optimistic selection is driven by the parent; `pending` disables the row
 * while a request is in flight.
 */

import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { ANSWER_GOING, ANSWER_MAYBE, ANSWER_CANT_GO } from './eventWording';

const optionsFor = (palette) => [
  { status: 'going', label: ANSWER_GOING, icon: 'checkmark-circle', color: palette.successDeep },
  { status: 'maybe', label: ANSWER_MAYBE, icon: 'help-circle', color: palette.warningDeep },
  { status: 'declined', label: ANSWER_CANT_GO, icon: 'close-circle', color: palette.dangerStrong },
];

const RsvpBar = memo(({ value, onChange, pending = false }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const options = optionsFor(palette);
  return (
  <View style={styles.container}>
    <Text style={styles.label}>Will you attend?</Text>
    <View style={styles.row}>
      {options.map((opt) => {
        const active = value === opt.status;
        return (
          <TouchableOpacity
            key={opt.status}
            style={[
              styles.segment,
              active && { backgroundColor: opt.color + '18', borderColor: opt.color },
            ]}
            onPress={() => onChange?.(opt.status)}
            disabled={pending}
            activeOpacity={0.8}
          >
            <Ionicons
              name={opt.icon}
              size={18}
              color={active ? opt.color : palette.textEventMuted}
            />
            <Text style={[styles.segmentText, active && { color: opt.color }]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </View>
  );
});

RsvpBar.displayName = 'RsvpBar';

const useStyles = makeStyles((p) => ({
  container: {
    marginTop: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: p.textSlateSecondary,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: p.lineSlate,
    backgroundColor: p.surface,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: p.textEventMuted,
  },
}));

export default RsvpBar;
