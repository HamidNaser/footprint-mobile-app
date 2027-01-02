/**
 * StarButton (028 T021) -- ☆ / ★ beside a person. Its own touch target, so a tap on the star never
 * reaches the row around it. `onPress()` is called with no arguments.
 */

import React, { memo, useCallback } from 'react';
import { Text, StyleSheet, TouchableOpacity } from 'react-native';
import { makeStyles } from '../theme/makeStyles';

// 111 T005: `glyphByState` ({ off, on } style objects) styles the glyph by state (an outline in one
// colour, a filled star in another) and wins over a host's `glyphStyle`. Absent, the look is today's.
const StarButton = memo(({ starred = false, onPress, name, style, glyphStyle, glyphByState }) => {
  const styles = useStyles();
  const handlePress = useCallback((event) => {
    event?.stopPropagation?.();
    onPress?.();
  }, [onPress]);

  const who = name ? ` ${name}` : '';
  return (
    <TouchableOpacity
      style={[styles.button, style]}
      onPress={handlePress}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      accessibilityRole="button"
      accessibilityLabel={starred ? `Remove${who} from Favorites` : `Add${who} to Favorites`}
      accessibilityState={{ selected: starred }}
      testID="star-button"
    >
      <Text style={[styles.glyph, starred && styles.glyphStarred, glyphStyle, glyphByState && (starred ? glyphByState.on : glyphByState.off)]}>{starred ? '★' : '☆'}</Text>
    </TouchableOpacity>
  );
});

StarButton.displayName = 'StarButton';

const useStyles = makeStyles((p) => ({
  button: { paddingHorizontal: 6, paddingVertical: 4, justifyContent: 'center', alignItems: 'center' },
  glyph: { fontSize: 22, color: p.textMuted },
  glyphStarred: { color: p.star },
}));

export default StarButton;
