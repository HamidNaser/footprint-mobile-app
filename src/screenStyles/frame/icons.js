/**
 * 084 T011: the two coloured header icons, drawn with `react-native-svg`: the calendar with a
 * star (Events) and the gold bell. Colours come from `useFrameColours().header` (the fixed
 * header colours in `theme/screenStyleColours.js`); nothing is written here.
 * Feature action icons live in the feature's own folder (stroke 1.8, round ends).
 */
import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useFrameColours } from './useFrameColours';

export function CalendarStarIcon({ size = 26 }) {
  const { calendar } = useFrameColours().header;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-calendar-star">
      <Rect x="3" y="5" width="18" height="16" rx="3" fill={calendar.body} stroke={calendar.edge} strokeWidth="1" />
      <Path d="M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2H3z" fill={calendar.top} />
      <Rect x="7" y="2.5" width="2.2" height="5" rx="1.1" fill={calendar.rings} />
      <Rect x="14.8" y="2.5" width="2.2" height="5" rx="1.1" fill={calendar.rings} />
      <Path
        d="M12 11.8l1.15 2.45 2.65.3-1.95 1.8.52 2.65L12 17.7l-2.37 1.3.52-2.65-1.95-1.8 2.65-.3z"
        fill={calendar.star}
      />
    </Svg>
  );
}

export function GoldBellIcon({ size = 26 }) {
  const { bell } = useFrameColours().header;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID="icon-gold-bell">
      <Path
        d="M12 3a6 6 0 0 0-6 6v3.6L4.4 16A1 1 0 0 0 5.3 17.5h13.4a1 1 0 0 0 .9-1.5L18 12.6V9a6 6 0 0 0-6-6z"
        fill={bell.body}
      />
      <Circle cx="12" cy="20" r="2" fill={bell.clapper} />
    </Svg>
  );
}
