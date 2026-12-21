import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { initials, parsePicture } from './groupPictures';

/**
 * 075 -- a group's round picture: its emoji or icon, or its initials (an unknown or missing key).
 * Initials look like `Avatar`'s circle: a soft colour that is the same every time for the same name.
 */

const FAMILIES = { Ionicons, MaterialCommunityIcons };

function hueFor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 360;
  return hash;
}

const GroupPicture = memo(({ picture, name = '', size = 40, style }) => {
  const dim = { width: size, height: size, borderRadius: size / 2 };
  const shown = parsePicture(picture);
  const hue = hueFor(name || '');
  const tint = { backgroundColor: `hsl(${hue}, 30%, 86%)` };
  const ink = `hsl(${hue}, 42%, 32%)`;

  if (shown?.kind === 'emoji') {
    return (
      <View testID="group-picture" style={[dim, styles.circle, styles.emojiBack, style]}>
        <Text style={{ fontSize: size * 0.52 }} allowFontScaling={false}>{shown.glyph}</Text>
      </View>
    );
  }
  if (shown?.kind === 'icon') {
    const Icon = FAMILIES[shown.family];
    return (
      <View testID="group-picture" style={[dim, styles.circle, tint, style]}>
        <Icon name={shown.name} size={size * 0.52} color={ink} />
      </View>
    );
  }
  const letters = initials(name);
  return (
    <View testID="group-picture" style={[dim, styles.circle, tint, style]}>
      {letters
        ? <Text style={[styles.initials, { fontSize: size * 0.4, color: ink }]} allowFontScaling={false}>{letters}</Text>
        : <Ionicons name="people" size={size * 0.52} color={ink} />}
    </View>
  );
});

GroupPicture.displayName = 'GroupPicture';

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  emojiBack: { backgroundColor: 'rgba(120,120,128,0.12)' },
  initials: { fontWeight: '700' },
});

export default GroupPicture;
