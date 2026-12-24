/**
 * Places theme -- the colours and count-badge style shared by the Places screen
 * (src/screens/PlacesScreen.js) and the components in src/components/places.
 *
 * 059: these are no longer fixed colours. They are read from the palette of the look the phone is on
 * (White gives exactly today's values), so there is no second theme system: `placesColours(palette)`
 * names the palette roles the Places screens use, `usePlacesColours()` is that for a component, and
 * `usePlacesStyles()` is the count badge.
 *   PRIMARY_COLOR  -- the brand blue as a FILL or border (selected chips, buttons)
 *   PRIMARY_TEXT   -- the same blue as TEXT or an icon on the page (lightened on Dark)
 *   TRAY_COLOR     -- 079 FR-003: the soft tray that holds an open city's places, the one role
 *                     079 adds (`placesTray`, research R7). On White a faint blue-white just
 *                     lighter than the panel (BACKGROUND_COLOR, unchanged, FR-008), the white
 *                     selected card showing on it; on Dark a lifted blue at least 1.15:1 from the
 *                     page, the selected card's `surface` and the picture paper, with the writing
 *                     on it at 4.5:1. No existing role met all of these on Dark.
 */
import { useMemo } from 'react';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

export function placesColours(palette) {
  return {
    PRIMARY_COLOR: palette.primary,
    PRIMARY_TEXT: palette.primaryText,
    SURFACE_COLOR: palette.surface,
    TEXT_COLOR: palette.text,
    TEXT_MUTED: palette.textSecondary,
    BORDER_COLOR: palette.lineGrey,
    BACKGROUND_COLOR: palette.backgroundBlue,
    TRAY_COLOR: palette.placesTray,
  };
}

export function usePlacesColours() {
  const { palette } = useLook();
  return useMemo(() => placesColours(palette), [palette]);
}

export const usePlacesStyles = makeStyles((p) => ({
  memoryBadge: {
    backgroundColor: p.placesTint,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  memoryBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: p.primaryText,
  },
}));
