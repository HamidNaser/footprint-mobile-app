/**
 * 092 T004: the line icons of New Friends. Invite and Requests are 088's glyphs, re-exported
 * rather than redrawn. The graduation cap ("Education") and briefcase ("Work") are drawn here with
 * `react-native-svg` in the same style (stroke 1.8, round ends, no fill). Colour, size and stroke
 * always come from the caller; nothing is written here.
 */
import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

export { InviteIcon, RequestsIcon } from '../family/icons';

const STROKE = 1.8;

function lineProps(color, strokeWidth) {
  return {
    fill: 'none', stroke: color, strokeWidth: strokeWidth ?? STROKE, strokeLinecap: 'round', strokeLinejoin: 'round',
  };
}

export function GraduationCapIcon({ color, size = 15, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-graduation-cap">
      <Path d="M2 9.5L12 5l10 4.5-10 4.5z" {...line} />
      <Path d="M6 11.3V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.7" {...line} />
      <Path d="M22 9.5V15" {...line} />
    </Svg>
  );
}

export function BriefcaseIcon({ color, size = 15, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-briefcase">
      <Rect x="3" y="7" width="18" height="13" rx="2" {...line} />
      <Path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" {...line} />
      <Path d="M3 12.5h18" {...line} />
    </Svg>
  );
}
