/**
 * 084 T016 -- the "Use this style" button, extracted unchanged from today's Places footer.
 * Disabled only while saving unless the caller says otherwise (`disabled`, T018's "pick equals
 * what is in use"). `colour` is an optional hook for the New look (T019).
 */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';

import { makeStyles } from '../../theme/makeStyles';

export default function UseButton({ buttonTestID, onPress, saving, disabled, colour }) {
  const styles = useStyles();
  const off = !!saving || !!disabled;
  return (
    <TouchableOpacity
      testID={buttonTestID}
      style={[styles.useButton, (saving || disabled) && styles.useButtonBusy, colour ? { backgroundColor: colour } : null]}
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: !!saving }}
      activeOpacity={0.7}
    >
      <Text style={styles.useLabel}>{saving ? 'Saving…' : 'Use this style'}</Text>
    </TouchableOpacity>
  );
}

const useStyles = makeStyles((p) => ({
  useButton: {
    minHeight: 48,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: p.primary,
  },
  useButtonBusy: {
    opacity: 0.6,
  },
  useLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.onPrimary,
  },
}));
