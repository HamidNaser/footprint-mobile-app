/**
 * 086 T013 (FR-038, FR-040): the line icons of New Home, drawn with `react-native-svg` in the New
 * screens' style (stroke 1.8, round ends, no fill). Colour, size and stroke always come from the
 * caller; nothing is written here.
 *
 * - `FilterIcon`: the Filter button's three lines of decreasing length.
 * - The Filter panel's rows: `PeopleIcon` (Everyone, Choose people), `HouseIcon` (Family),
 *   `PersonPlusIcon` (Friends: 088's Invite glyph, re-exported rather than redrawn) and `StarIcon`
 *   (Favorites).
 */
import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

export { InviteIcon as PersonPlusIcon } from '../family/icons';

const STROKE = 1.8;

function lineProps(color, strokeWidth) {
  return {
    fill: 'none', stroke: color, strokeWidth: strokeWidth ?? STROKE, strokeLinecap: 'round', strokeLinejoin: 'round',
  };
}

export function FilterIcon({ color, size = 18, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-filter">
      <Path d="M4 7h16" {...line} />
      <Path d="M7 12h10" {...line} />
      <Path d="M10 17h4" {...line} />
    </Svg>
  );
}

export function PeopleIcon({ color, size = 17, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-people">
      <Circle cx="9" cy="8" r="3.5" {...line} />
      <Path d="M2.5 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1" {...line} />
      <Path d="M15.5 4.6a3.5 3.5 0 0 1 0 6.8" {...line} />
      <Path d="M18.5 14.2a5 5 0 0 1 3 4.8v1" {...line} />
    </Svg>
  );
}

export function HouseIcon({ color, size = 17, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-house">
      <Path d="M3.5 10.5L12 4l8.5 6.5" {...line} />
      <Path d="M5.5 9v10.5h13V9" {...line} />
    </Svg>
  );
}

export function StarIcon({ color, size = 17, strokeWidth }) {
  const line = lineProps(color, strokeWidth);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-star">
      <Path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z" {...line} />
    </Svg>
  );
}
