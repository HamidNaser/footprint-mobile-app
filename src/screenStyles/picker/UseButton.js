/**
 * 084 T016 -- the "Use this style" button, extracted unchanged from today's Places footer.
 * Disabled only while saving unless the caller says otherwise (`disabled`, T018's "pick equals
 * what is in use"). `colour` is an optional fill. `framed` (084 T019, from `usePickerLook()`)
 * draws the restyled button of brief "Screen styles picker": full width, 12px corners, fill `c`
 * (40% opacity while off, i.e. the pick is not different or a save is running), white 13px
 * semibold, 10px padding, at least 44 high.
 */
import React from 'react';
import { Pressable, Text, TouchableOpacity } from 'react-native';

import { makeStyles } from '../../theme/makeStyles';

export default function UseButton({ buttonTestID, onPress, saving, disabled, colour, framed }) {
  const styles = useStyles();
  const off = !!saving || !!disabled;
  if (framed) {
    return (
      // Pressable, not TouchableOpacity: the 40% is a plain style, never animated over.
      <Pressable
        testID={buttonTestID}
        style={({ pressed }) => [
          framedLayout.button,
          { backgroundColor: framed.c, opacity: off ? 0.4 : pressed ? 0.7 : 1 },
        ]}
        onPress={onPress}
        disabled={off}
        accessibilityRole="button"
        accessibilityState={{ disabled: off, busy: !!saving }}
      >
        <Text style={[framedLayout.label, { color: framed.onButton }]}>{saving ? 'Saving…' : 'Use this style'}</Text>
      </Pressable>
    );
  }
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

// The restyled button's sizes; its colours follow the cover, so they are passed inline (R8).
const framedLayout = {
  button: {
    alignSelf: 'stretch',
    minHeight: 44,
    padding: 10,
    marginHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 13, fontWeight: '600' },
};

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
