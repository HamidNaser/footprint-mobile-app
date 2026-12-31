/**
 * 088 T007: line icons of the shared New parts, drawn with `react-native-svg` (stroke 1.8, round
 * ends). The colour always comes from the caller (the frame's colours); nothing is written here.
 */
import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

const STROKE = 1.8;

function Line({ d, size, color, testID }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID={testID}>
      <Path d={d} fill="none" stroke={color} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export const BackArrowIcon = ({ size = 24, color }) => (
  <Line d="M20 12H4M10 6l-6 6 6 6" size={size} color={color} testID="icon-back" />
);
export const ChevronRightIcon = ({ size = 17, color }) => (
  <Line d="M9 6l6 6-6 6" size={size} color={color} testID="icon-chevron-right" />
);
export const ChevronUpIcon = ({ size = 17, color }) => (
  <Line d="M6 15l6-6 6 6" size={size} color={color} testID="icon-chevron-up" />
);
export const ChevronDownIcon = ({ size = 17, color }) => (
  <Line d="M6 9l6 6 6-6" size={size} color={color} testID="icon-chevron-down" />
);

export function VerticalDotsIcon({ size = 17, color }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-dots">
      <Circle cx="12" cy="5" r="1.8" fill={color} />
      <Circle cx="12" cy="12" r="1.8" fill={color} />
      <Circle cx="12" cy="19" r="1.8" fill={color} />
    </Svg>
  );
}
