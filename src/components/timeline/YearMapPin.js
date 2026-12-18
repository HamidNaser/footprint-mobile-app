/**
 * 033 T021: `YearMapPin` -- the glyph `YearMap` draws inside each `Marker`.
 *
 * Pure presentation, and deliberately not itself a `Marker` (unlike `NumberedPin`, which wraps
 * its own): `YearMap` already knows each pin's own identity -- its merge key, and whether it is
 * the current photo's place -- and needs that on the `Marker` itself (its `testID`, for a test
 * to tell one pin from another, since the shared `react-native-maps` stub makes every map
 * export the very same component). This file owns only what the pin looks like.
 *
 * FR-009: the current photo's own place is marked *and* labelled distinctly from the others --
 * a larger, primary-coloured dot carrying a text label with the place's name, where the others
 * are a small, neutral dot with no label. A pin with no name (the server sent a point but no
 * place name) still marks the current photo's place; it just has nothing to write on the label.
 */

import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

/**
 * The current photo's place is drawn in the app's primary blue (`palette.primary`), as
 * `MemoryRouteMap`'s own route colour and `PlaceMapPreview`'s pin both use it -- the colour this
 * app already uses to mean "this one, specifically". The others are the grey it uses for a
 * secondary/unselected element (`palette.pinUnknown`; `YearMedia`'s position line,
 * `MemoryRouteMap`'s subtitle).
 */
function YearMapPin({ name, current = false }) {
  const styles = useStyles();
  const { palette } = useLook();
  return (
    <View style={styles.wrap}>
      {current && !!name && (
        <View style={styles.label}>
          <Text testID="year-map-current-label" style={styles.labelText} numberOfLines={1}>
            {name}
          </Text>
        </View>
      )}
      <View
        testID="year-map-pin-dot"
        style={[
          styles.dot,
          current ? styles.dotCurrent : styles.dotOther,
          { backgroundColor: current ? palette.primary : palette.pinUnknown },
        ]}
      />
    </View>
  );
}

export default memo(YearMapPin);

const useStyles = makeStyles((p) => ({
  wrap: {
    alignItems: 'center',
  },
  dot: {
    borderRadius: 999,
    borderWidth: 2,
    borderColor: p.onMedia,
  },
  dotCurrent: {
    width: 20,
    height: 20,
  },
  dotOther: {
    width: 12,
    height: 12,
  },
  label: {
    marginBottom: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: p.primary,
    maxWidth: 160,
  },
  labelText: {
    color: p.onPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
}));
