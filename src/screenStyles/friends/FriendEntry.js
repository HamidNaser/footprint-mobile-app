/**
 * 092 T004: one friend in New Friends, on 088's `NewPersonRow` (FR-006, FR-007, FR-010, FR-011,
 * FR-024). Picture else initials, the name, the star and the three dots. `small` is the tree: a
 * 26px circle and the friend's location as the second line; the list shows no second line (its
 * detail lines come from the host as `children`). It draws no card surface: the host wraps it.
 *
 * - Star: `starFor(friend.id, friend.name, style, glyphStyle)` as Classic calls it (today's
 *   "Add X to Favorites" / "Remove X from Favorites"), 17px in the frame text colour, a 44 touch
 *   area. `star` replaces it outright (the preview passes a static one); `null` means none.
 * - Dots: only for a friend with an account (`friend.id`, Classic's `FriendMenuButton` rule), and
 *   they only call `onDots(friend)`; the inline actions are the host's, passed as `children`.
 * - The row calls `onPress(friend)`; the row, the star and the dots each do only their own action.
 * - `selectedSurface={false}` (T005): a host whose selected `Card` is the highlight keeps the
 *   row's selected state without a second fill inside the card.
 */
import React, { useMemo } from 'react';

import { NewPersonRow } from '../../components/newLook/NewPersonRow';
import { useFrameColours } from '../frame/useFrameColours';

const STAR_TARGET = { minWidth: 44, minHeight: 44 };

export function FriendEntry({
  friend, small, selected, selectedSurface, onPress, onDots, starFor, star, hint, children,
}) {
  const { panel } = useFrameColours();
  const glyphStyle = useMemo(() => ({ fontSize: 17, color: panel.text }), [panel.text]);

  const shownStar = star !== undefined
    ? star
    : (starFor ? starFor(friend.id, friend.name, STAR_TARGET, glyphStyle) : null);

  return (
    <NewPersonRow
      name={friend.name}
      uri={friend.avatar || undefined}
      lines={small ? [friend.location] : undefined}
      small={small}
      star={shownStar}
      selected={selected}
      selectedSurface={selectedSurface}
      hint={hint}
      onPress={onPress ? () => onPress(friend) : undefined}
      onDots={friend.id && onDots ? () => onDots(friend) : undefined}
    >
      {children}
    </NewPersonRow>
  );
}

export default FriendEntry;
