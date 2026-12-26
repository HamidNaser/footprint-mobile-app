/**
 * 084 T011: a vertical two-colour gradient that fills its parent, behind the content
 * (`react-native-svg`, already installed; no native module added). `colors: [top, bottom]`;
 * `radius` rounds the corners. Never takes touches.
 */
import React, { useRef } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

let nextId = 0;

export function Gradient({ colors, radius = 0 }) {
  const id = useRef(null);
  if (id.current === null) {
    nextId += 1;
    id.current = `frame-gradient-${nextId}`;
  }
  const [top, bottom] = colors;
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      pointerEvents="none"
      testID="frame-gradient"
    >
      <Defs>
        <LinearGradient id={id.current} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={top} />
          <Stop offset="1" stopColor={bottom ?? top} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" rx={radius} ry={radius} fill={`url(#${id.current})`} />
    </Svg>
  );
}

export default Gradient;
