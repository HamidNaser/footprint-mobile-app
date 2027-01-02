/**
 * 084 T013: the person's picture or initials in a circle with a 1.5px line border (contract
 * section 4). 32px by default, 26 small. Draws the app's own `Avatar` inside the border.
 */
import React from 'react';
import { Text, View } from 'react-native';

import Avatar from '../../components/Avatar';
import { initialsFor } from '../../utils/initials';
import { useFrameColours } from './useFrameColours';

const BORDER = 1.5;

/**
 * 111 T004: `solid` draws a person without a photo as bold first-and-last initials in the look's
 * on-accent colour on a solid accent circle; a photo still shows the photo. Absent, nothing changes.
 * The letters are Math.round(size * 0.38) (14 at 38, 13 at 34, as the approved pictures) and do not
 * grow with the system text size, so they stay inside the circle (as GroupPicture's initials).
 */
export function InitialsCircle({ name, uri, size = 32, tone = 'panel', solid = false }) {
  const colours = useFrameColours();
  const borderColor = tone === 'te' ? colours.te.border : colours.panel.line;
  if (solid && !uri) {
    return (
      <View
        testID="initials-circle"
        style={{
          width: size, height: size, borderRadius: size / 2, backgroundColor: colours.te.filledPill,
          alignItems: 'center', justifyContent: 'center',
        }}
      >
        <Text
          style={{ fontSize: Math.round(size * 0.38), fontWeight: '700', color: colours.te.onFilledPill }}
          allowFontScaling={false}
        >
          {initialsFor(name)}
        </Text>
      </View>
    );
  }
  return (
    <View
      testID="initials-circle"
      style={{
        width: size, height: size, borderRadius: size / 2, borderWidth: BORDER, borderColor,
        overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <Avatar src={uri} name={name} size={size - BORDER * 2} />
    </View>
  );
}

export default InitialsCircle;
