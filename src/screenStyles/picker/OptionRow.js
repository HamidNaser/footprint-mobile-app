/**
 * 084 T016 -- one option row of the Screen styles picker: a preview, the name, and "In use" on
 * the row in use. Extracted unchanged from today's Places rows; Places and the screen sections
 * share it. The whole row is the tap target that picks the style.
 *
 * `preview` is whatever draws the picture (Places: a live preview; a screen section: a box).
 * `colour` and `selectedColour` are optional hooks for the New look (T019); with neither, the row
 * looks as it always has.
 */
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

export default function OptionRow({
  rowTestID, inUseTestID, label, selected, inUse, onPress, preview, selectedColour,
}) {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <TouchableOpacity
      testID={rowTestID}
      style={[styles.option, selected && styles.optionSelected, selected && selectedColour ? { borderColor: selectedColour } : null]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={inUse ? `${label}, in use` : label}
      activeOpacity={0.7}
    >
      {preview}
      <Text style={styles.optionName}>{label}</Text>
      {inUse ? (
        <View testID={inUseTestID} style={styles.inUse}>
          <Ionicons name="checkmark-circle" size={18} color={palette.primaryText} />
          <Text style={styles.inUseText}>In use</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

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
