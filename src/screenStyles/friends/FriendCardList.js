/**
 * 092 T005: the New Friends List (FR-006, FR-007, FR-024). One frame `Card` per friend, in the
 * order given (today's `getFriends` order), `selected` when it is the highlighted friend; inside
 * it the `FriendEntry` top row (circle, name, star, dots). Below the row, lined up under the name,
 * one line per value present, worded as Classic's `FriendListCard`: "Lives in X", "Born X",
 * "Went to X", "Works at X" (values shown as stored, no icons), 11px muted in the frame text
 * colour. 5 between cards.
 *
 * - Tapping a card (the top row or its detail lines) calls `onFriendPress(friend)`, the screen's own handler, which opens the
 *   journal with Classic's params and sets `selectedFriend` (the highlight). The card is the only
 *   highlight: the row reports the selected state but draws no second fill inside it.
 * - Star and dots are the entry's own (`starFor`, `onDots`) and do only their own action.
 * - `renderUnder(friend)` puts something under that entry, after its details (T013's actions).
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '../frame/Card';
import { useFrameColours } from '../frame/useFrameColours';
import { FriendEntry } from './FriendEntry';

// The row's 8px padding + the 32px circle + its 9px gap: the name's left edge (the brief's
// "indented 40" past the circle, as NewPersonRow lays it out; Family's offer link uses the same).
const DETAIL_INDENT = 49;

const layout = {
  card: { paddingVertical: 6, paddingHorizontal: 8, marginBottom: 5 },
  details: { paddingLeft: DETAIL_INDENT, paddingRight: 8, paddingBottom: 4 },
  line: { fontSize: 11, opacity: 0.75, lineHeight: 16 },
};

/** Classic's detail labels, in Classic's order; a line only for a value present. */
const DETAILS = [
  ['location', 'Lives in'],
  ['birthday', 'Born'],
  ['education', 'Went to'],
  ['work', 'Works at'],
];

const presentValue = (value) => (typeof value === 'string' ? value.trim() : value);

/** The lines a friend shows, as "Label value" strings, only for values present. */
const detailLinesOf = (friend) => DETAILS
  .map(([key, label]) => [label, presentValue(friend[key])])
  .filter(([, value]) => value)
  .map(([label, value]) => `${label} ${value}`);

function FriendDetails({ friend, onPress }) {
  const { panel } = useFrameColours();
  const lines = detailLinesOf(friend);
  if (lines.length === 0) return null;
  return (
    // The whole card opens the journal, as Classic's did: the lines call the same handler as the
    // row. The row's button speaks them (its accessibility hint carries them; its label stays the name), so each line's Text is hidden
    // from screen readers (Android no-hide-descendants, iOS accessibilityElementsHidden) and each
    // friend stays one button.
    <Pressable
      testID="friend-detail-lines"
      onPress={onPress ? () => onPress(friend) : undefined}
      accessible={false}
      importantForAccessibility="no"
      style={layout.details}
    >
      {lines.map((text) => (
        <Text
          key={text}
          testID="friend-detail-line"
          numberOfLines={1}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[layout.line, { color: panel.text }]}
        >
          {text}
        </Text>
      ))}
    </Pressable>
  );
}

export function FriendCardList({
  friends, selectedFriend, onFriendPress, starFor, onDots, renderUnder,
}) {
  return (
    <View testID="friend-card-list">
      {(friends || []).map((friend, index) => {
        const selected = selectedFriend?.id != null && selectedFriend.id === friend.id;
        return (
          <Card key={friend.id ?? `friend-${index}`} selected={selected} style={layout.card}>
            <FriendEntry
              friend={friend}
              selected={selected}
              selectedSurface={false}
              onPress={onFriendPress}
              onDots={onDots}
              starFor={starFor}
              hint={detailLinesOf(friend).join(', ') || undefined}
            >
              <FriendDetails friend={friend} onPress={onFriendPress} />
              {renderUnder ? renderUnder(friend) : null}
            </FriendEntry>
          </Card>
        );
      })}
    </View>
  );
}

export default FriendCardList;
