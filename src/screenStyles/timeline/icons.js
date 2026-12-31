/**
 * 094 T006: the line icons of New Timeline, drawn with `react-native-svg` in the style of 088/092
 * (stroke 1.8, round ends, no fill). `PictureIcon` is the small picture on the count chip (11) and
 * the "unavailable picture" slot (16); `QuillIcon` the "Written, no photos" slot (16). Colour, size
 * and stroke always come from the caller; nothing is written here.
 */
import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

const STROKE = 1.8;

function lineProps(color, strokeWidth) {
  return {
    fill: 'none', stroke: color, strokeWidth: strokeWidth ?? STROKE, strokeLinecap: 'round', strokeLinejoin: 'round',
  };
}

export function PictureIcon({ color, size = 11, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-picture">
      <Rect x="3" y="4" width="18" height="16" rx="2.5" {...line} />
      <Circle cx="9" cy="9.5" r="1.8" {...line} />
      <Path d="M21 15.5l-5-5L5 20" {...line} />
    </Svg>
  );
}

export function QuillIcon({ color, size = 16, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-quill">
      <Path d="M20 4C11 4 6 9.5 5.5 18.5" {...line} />
      <Path d="M20 4c0 7-4.5 12-12 12.5" {...line} />
      <Path d="M4 21l3-3" {...line} />
    </Svg>
  );
}
