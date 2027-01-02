/**
 * 084 T016 -- one option row of the Screen styles picker: a preview, the name, and "In use" on
 * the row in use. Extracted unchanged from today's Places rows; Places and the screen sections
 * share it. The whole row is the tap target that picks the style.
 *
 * `preview` is whatever draws the picture (Places: a live preview; a screen section: a box).
 * `framed` (084 T019, from
 * `usePickerLook()`) draws the restyled row of brief "Screen styles picker": white (Dark: card),
 * 12px corners, 9px padding, 14px gap, 8px below, 10px side margin; picked 2px in `c`, others 1px
 * line; name 13.5 bold; "✓ In use" 12.5 semibold. Without it the row looks as it always has.
 */
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';
import { useFrameColours } from '../frame/useFrameColours';

export default function OptionRow({
  rowTestID, inUseTestID, label, selected, inUse, onPress, preview, framed, note,
}) {
  const { palette } = useLook();
  const { panel } = useFrameColours();
  const styles = useStyles();
  // 111 final review: a row's help line is read aloud after the name; without one, as before.
  const spoken = note ? `${label}, ${note}` : label;
  const a11yLabel = inUse ? `${spoken}, in use` : spoken;
  if (framed) {
    return (
      <TouchableOpacity
        testID={rowTestID}
        style={[
          framedLayout.option,
          {
            backgroundColor: framed.row,
            borderWidth: selected ? 2 : 1,
            borderColor: selected ? framed.c : framed.rowLine,
          },
        ]}
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={a11yLabel}
        activeOpacity={0.7}
      >
        {preview}
        {note ? (
          <View style={framedLayout.labelColumn}>
            <Text style={[framedLayout.name, { color: framed.text }]}>{label}</Text>
            <Text style={[framedLayout.note, { color: panel.secondary }]}>{note}</Text>
          </View>
        ) : (
          <Text style={[framedLayout.name, { color: framed.text }]}>{label}</Text>
        )}
        {inUse ? (
          <View testID={inUseTestID}>
            <Text style={[framedLayout.inUse, { color: framed.text }]}>{'✓ In use'}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  }
  return (
    <TouchableOpacity
      testID={rowTestID}
      style={[styles.option, selected && styles.optionSelected]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={a11yLabel}
      activeOpacity={0.7}
    >
      {preview}
      {note ? (
        <View style={framedLayout.labelColumn}>
          <Text style={[styles.optionName, framedLayout.plainName]}>{label}</Text>
          <Text style={[framedLayout.note, framedLayout.plainNote, { color: panel.secondary }]}>{note}</Text>
        </View>
      ) : (
        <Text style={styles.optionName}>{label}</Text>
      )}
      {inUse ? (
        <View testID={inUseTestID} style={styles.inUse}>
          <Ionicons name="checkmark-circle" size={18} color={palette.primaryText} />
          <Text style={styles.inUseText}>In use</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

// The restyled row's sizes; its colours follow the look, so they are passed inline (R8).
const framedLayout = {
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    padding: 9,
    gap: 14,
    marginBottom: 8,
    marginHorizontal: 10,
    borderRadius: 12,
  },
  name: { flex: 1, fontSize: 13.5, fontWeight: '700' },
  inUse: { fontSize: 12.5, fontWeight: '600' },
  // 111 T004: the help line under a label.
  labelColumn: { flex: 1 },
  plainName: { flex: 0, marginLeft: 0, marginStart: 16 },
  plainNote: { marginStart: 16 },
  note: { fontSize: 12, lineHeight: 16, marginTop: 2 },
};

const useStyles = makeStyles((p) => ({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    padding: 10,
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.surface,
  },
  optionSelected: {
    borderColor: p.primary,
    borderWidth: 2,
  },
  optionName: {
    flex: 1,
    marginLeft: 16,
    fontSize: 16,
    fontWeight: '600',
    color: p.textStrong,
  },
  inUse: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inUseText: {
    marginLeft: 4,
    fontSize: 15,
    fontWeight: '600',
    color: p.primaryText,
  },
}));
