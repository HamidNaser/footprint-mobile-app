/**
 * 084 T011: the header's calendar (Events) and bell (Notifications).
 * 110 T008 (FR-013, research R5): both are outline icons -- Ionicons `calendar-outline` and
 * `notifications-outline`, 24pt -- in the accent `panel.strong` (Light #875333, Dark #D3A477),
 * replacing 084's coloured calendar-with-star and gold bell. The export names stay so callers
 * don't change. Colours come from `useFrameColours()`; nothing is written here.
 */
import React from 'react';
import { Ionicons } from '@expo/vector-icons';

import { useFrameColours } from './useFrameColours';

export function CalendarStarIcon({ size = 24 }) {
  const { panel } = useFrameColours();
  return <Ionicons name="calendar-outline" size={size} color={panel.strong} testID="icon-calendar" />;
}

export function GoldBellIcon({ size = 24 }) {
  const { panel } = useFrameColours();
  return <Ionicons name="notifications-outline" size={size} color={panel.strong} testID="icon-bell" />;
}
