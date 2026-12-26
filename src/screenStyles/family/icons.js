/**
 * 088 T013: the three round-icon glyphs of New Family's heading row, drawn with `react-native-svg`
 * as plain line icons (stroke 1.8, round ends, as the frame's contract asks). The colour, size and
 * stroke come from `RoundIconButton`'s `renderIcon({ color, size, strokeWidth })`; nothing is
 * written here.
 *
 * - Add a relative: two people with a plus (a family growing by one).
 * - Invite family: one person with a plus.
 * - Requests: a tray.
 */
import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

const STROKE = 1.8;

function lineProps(color, strokeWidth) {
  return {
    fill: 'none', stroke: color, strokeWidth: strokeWidth ?? STROKE, strokeLinecap: 'round', strokeLinejoin: 'round',
  };
}

export function AddRelativeIcon({ color, size = 18, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-add-relative">
      <Circle cx="8.5" cy="8" r="3" {...line} />
      <Path d="M3 19v-1a4.5 4.5 0 0 1 4.5-4.5h2A4.5 4.5 0 0 1 14 18v1" {...line} />
      <Path d="M14.5 5.3a3 3 0 0 1 0 5.4" {...line} />
      <Path d="M16.5 13.7a4.5 4.5 0 0 1 1.6 1.3" {...line} />
      <Path d="M20 15.5v5M17.5 18h5" {...line} />
    </Svg>
  );
}

export function InviteIcon({ color, size = 18, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-invite">
      <Circle cx="10" cy="8" r="3.5" {...line} />
      <Path d="M3.5 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1" {...line} />
      <Path d="M19 8v6M16 11h6" {...line} />
    </Svg>
  );
}

export function RequestsIcon({ color, size = 18, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-requests">
      <Path d="M4 13.5l2.2-7.2A2 2 0 0 1 8.1 5h7.8a2 2 0 0 1 1.9 1.3l2.2 7.2" {...line} />
      <Path d="M4 13.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4.5h-4.5l-1 2h-5l-1-2z" {...line} />
    </Svg>
  );
}
