/**
 * 084 T013: the person's picture or initials in a circle with a 1.5px line border (contract
 * section 4). 32px by default, 26 small. Draws the app's own `Avatar` inside the border.
 */
import React from 'react';
import { View } from 'react-native';

import Avatar from '../../components/Avatar';
import { useFrameColours } from './useFrameColours';

const BORDER = 1.5;

export function InitialsCircle({ name, uri, size = 32, tone = 'panel' }) {
  const colours = useFrameColours();
  const borderColor = tone === 'te' ? colours.te.border : colours.panel.line;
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
