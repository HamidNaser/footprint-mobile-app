/**
 * Places theme -- the colours and count-badge style the Places screen uses.
 * Same values as the constants in src/screens/PlacesScreen.js.
 */
import { StyleSheet } from 'react-native';

export const PRIMARY_COLOR = '#4361ee';
export const SURFACE_COLOR = '#FFFFFF';
export const TEXT_COLOR = '#333333';
export const TEXT_MUTED = '#666666';
export const BORDER_COLOR = '#e0e0e0';
export const BACKGROUND_COLOR = '#F0F4FF';

export const placesStyles = StyleSheet.create({
  memoryBadge: {
    backgroundColor: '#E8F0FE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  memoryBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: PRIMARY_COLOR,
  },
});
