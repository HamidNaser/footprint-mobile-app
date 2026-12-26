/**
 * 092 T007: the New Friends Tree (FR-008 to FR-012, FR-021, FR-023), as the agreed drawing.
 *
 * - Your card at the left: 72 wide including its 1.5px connector-colour border, 12px corners, the
 *   card fill, padding 8/4 with 3px gaps; 088's circle, the name (11px, may wrap) and "You" (10px).
 *   No "Born", no badge. From `treeData.user` (today's `toTreeData`), else the signed-in `user`.
 * - The 14px `Trunk` under it, then one `TreeRow` per place from `treeRows(treeData)` (today's
 *   order and grouping; the category icon on the first place of its kind; the upright stops on the
 *   last row). Each row holds one frame `Card` (1px line border, 8px corners, light shadow), always
 *   open: a header on 088's `NewPersonRow` (26 circle with the place's initials, the name,
 *   "1 friend"/"N friends", no chevron) whose tap calls `onOrgPress(org)` (the group journal, as
 *   Classic); then each friend below a 1px line rule, `FriendEntry small` (26 circle, name,
 *   location, star, dots), whose tap calls `onFriendPress(friend)`. A friend in two places is in
 *   both boxes.
 * - Below the tree, not joined to the lines: one `Card` with "Not in a group (N)", "No school or
 *   workplace recorded yet." and those friends, each below a rule (Classic's texts).
 * - `onDots(friend, placeKey)` and `renderUnder(friend, placeKey)`: `placeKey` is the place's id
 *   (`education:mit`) or `'ungrouped'`, so T012/T013 open the actions under the entry tapped.
 *
 * The empty and failed states are the screen's (T008), as Classic's `TreeView` decides them.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { Card } from '../frame/Card';
import { Gradient } from '../frame/Gradient';
import { useFrameColours } from '../frame/useFrameColours';
import { NewInitialsCircle } from '../../components/newLook/NewInitialsCircle';
import { NewPersonRow } from '../../components/newLook/NewPersonRow';
import { FriendEntry } from './FriendEntry';
import { TreeRow, Trunk } from './TreeLines';
import { treeRows } from './treeRows';

const YOU_WIDTH = 72;
const YOU_BORDER = 1.5;
const YOU_RADIUS = 12;

const layout = {
  you: {
    width: YOU_WIDTH, borderWidth: YOU_BORDER, borderRadius: YOU_RADIUS,
    paddingVertical: 8, paddingHorizontal: 4, gap: 3, alignItems: 'center',
  },
  youName: { fontSize: 11, lineHeight: 14, textAlign: 'center' },
  youWord: { fontSize: 10, opacity: 0.75 },
  box: { paddingVertical: 6, paddingHorizontal: 8 },
  rule: { borderTopWidth: 1 },
  title: { fontSize: 13, fontWeight: '600', paddingHorizontal: 8, paddingTop: 6 },
  hint: { fontSize: 11, opacity: 0.75, paddingHorizontal: 8, paddingBottom: 6 },
};

export const friendsCount = (n) => (n === 1 ? '1 friend' : `${n} friends`);

function YouCard({ person }) {
  const { panel } = useFrameColours();
  return (
    <View testID="friends-tree-you" style={[layout.you, { borderColor: panel.connector }]}>
      <Gradient colors={panel.card} radius={YOU_RADIUS - YOU_BORDER} />
      <NewInitialsCircle name={person.name} uri={person.avatar || undefined} />
      <Text style={[layout.youName, { color: panel.text }]}>{person.name}</Text>
      <Text style={[layout.youWord, { color: panel.text }]}>You</Text>
    </View>
  );
}

/** One friend below a 1px rule, in a place's box or the "Not in a group" box. */
function FriendRow({ friend, placeKey, selectedFriend, onFriendPress, onDots, starFor, star, renderUnder }) {
  const { panel } = useFrameColours();
  const selected = selectedFriend?.id != null && selectedFriend.id === friend.id;
  return (
    <View testID="friends-tree-friend" style={[layout.rule, { borderTopColor: panel.line }]}>
      <FriendEntry
        friend={friend}
        small
        selected={selected}
        onPress={onFriendPress}
        onDots={onDots ? (f) => onDots(f, placeKey) : undefined}
        starFor={starFor}
        star={star}
      >
        {renderUnder ? renderUnder(friend, placeKey) : null}
      </FriendEntry>
    </View>
  );
}

function PlaceBox({ org, onOrgPress, ...rowProps }) {
  const friends = Array.isArray(org.friends) ? org.friends : [];
  return (
    <View testID="friends-tree-box">
      <Card style={layout.box}>
        <View testID="friends-tree-box-header">
          <NewPersonRow
            name={org.name}
            lines={[friendsCount(friends.length)]}
            small
            onPress={onOrgPress ? () => onOrgPress(org) : undefined}
          />
        </View>
        {friends.map((friend, index) => (
          <FriendRow key={friend.id ?? `friend-${index}`} friend={friend} placeKey={org.id} {...rowProps} />
        ))}
      </Card>
    </View>
  );
}

function UngroupedBox({ friends, ...rowProps }) {
  const { panel } = useFrameColours();
  return (
    <View testID="friends-tree-ungrouped">
      <Card style={layout.box}>
        <Text accessibilityRole="header" style={[layout.title, { color: panel.text }]}>
          {`Not in a group (${friends.length})`}
        </Text>
        <Text style={[layout.hint, { color: panel.text }]}>No school or workplace recorded yet.</Text>
        {friends.map((friend, index) => (
          <FriendRow key={friend.id ?? `friend-${index}`} friend={friend} placeKey="ungrouped" {...rowProps} />
        ))}
      </Card>
    </View>
  );
}

export function FriendTree({
  treeData, ungrouped, user, onFriendPress, onOrgPress, selectedFriend, starFor, star, onDots, renderUnder,
}) {
  const rows = treeRows(treeData);
  const person = treeData?.user || { name: user?.name ?? 'You', avatar: user?.avatarUrl ?? null };
  const rowProps = { selectedFriend, onFriendPress, onDots, starFor, star, renderUnder };
  const loose = Array.isArray(ungrouped) ? ungrouped : [];

  return (
    <View testID="friends-tree">
      <YouCard person={person} />
      <Trunk />
      {rows.map(({ org, category, isLast }) => (
        <TreeRow key={org.id} category={category} isLast={isLast}>
          <PlaceBox org={org} onOrgPress={onOrgPress} {...rowProps} />
        </TreeRow>
      ))}
      {loose.length > 0 ? <UngroupedBox friends={loose} {...rowProps} /> : null}
    </View>
  );
}

export default FriendTree;
