/**
 * 096 T007 (FR-020; brief "New event button"): the calendar-plus icon of the heading row's round
 * "New event" button, drawn with `react-native-svg` in a 24 box: a rounded rectangle (x3 y5 w18
 * h16 r3), a line at y10, ticks at x8 and x16 (y3 to 7) and a plus (x12 y13 to 18, y15.5 x9.5 to
 * 14.5), round ends, no fill.
 *
 * 16px, stroke 2, as the plan and the brief say. `RoundIconButton` passes its own size 18 and
 * stroke 1.8 to `renderIcon`; the screen passes only the colour on, so those are not used here.
 * The colour always comes from the button (strong; Dark: ink); nothing is written here.
 */
import React from 'react';
import Svg, { Line, Rect } from 'react-native-svg';

export const CALENDAR_PLUS_SIZE = 16;
export const CALENDAR_PLUS_STROKE = 2;

export function CalendarPlusIcon({ color, size = CALENDAR_PLUS_SIZE, strokeWidth = CALENDAR_PLUS_STROKE }) {
  const line = {
    fill: 'none', stroke: color, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-calendar-plus">
      <Rect x="3" y="5" width="18" height="16" rx="3" {...line} />
      <Line x1="3" y1="10" x2="21" y2="10" {...line} />
      <Line x1="8" y1="3" x2="8" y2="7" {...line} />
      <Line x1="16" y1="3" x2="16" y2="7" {...line} />
      <Line x1="12" y1="13" x2="12" y2="18" {...line} />
      <Line x1="9.5" y1="15.5" x2="14.5" y2="15.5" {...line} />
    </Svg>
  );
}

export default CalendarPlusIcon;
