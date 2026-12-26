/**
 * 092 T009: New Friends' picker preview (74 x 104; 084 contract section on `Preview`).
 *
 * The List tab drawn at four times the size and scaled down: the script "Friends", the List and
 * Tree tabs (List chosen), the heading row "YOUR FRIENDS" with its two round icons (no count) and
 * three friend cards, all through the real New parts (`UnderlineTabs`, `HeadingRow`,
 * `FriendCardList`). Invented friends, given as plain data, with initials and no pictures; the
 * star is a static glyph (filled for two, empty for one), not the screen's star button. It makes
 * no request, sets no timer and reads no navigator, account, safe area or network picture, so
 * `NewHeader` (which reads the navigator and the account) is not used: the title is drawn from the
 * same script font. Family's preview (088 T017) is the precedent.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { HeadingRow } from '../frame/HeadingRow';
import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import { useScriptFont } from '../../theme/scriptFont';
import { FriendCardList } from './FriendCardList';
import { InviteIcon, RequestsIcon } from './icons';

const BOX = { width: 74, height: 104 };
const SCALE = 4; // drawn 296 x 416, shown at a quarter
const FULL = { width: BOX.width * SCALE, height: BOX.height * SCALE };

const TABS = [{ id: 'list', label: 'List' }, { id: 'tree', label: 'Tree' }];
const noop = () => {};

// Invented friends (no pictures, so every circle shows initials).
const FRIENDS = [
  { id: 'f-1', name: 'Priya Shah', location: 'Seattle', education: 'MIT', work: 'Microsoft', starred: true },
  { id: 'f-2', name: 'Jafar Ahmad', location: 'Austin', education: 'University of Jordan', starred: true },
  { id: 'f-3', name: 'Lina Haddad', location: 'Amman', starred: false },
];

const layout = {
  box: { width: BOX.width, height: BOX.height, overflow: 'hidden' },
  // Scaled about its centre, so it is placed to have its top left at the box's top left.
  full: {
    position: 'absolute',
    left: (BOX.width - FULL.width) / 2,
    top: (BOX.height - FULL.height) / 2,
    width: FULL.width,
    height: FULL.height,
    transform: [{ scale: 1 / SCALE }],
    overflow: 'hidden',
  },
  title: { fontSize: 34, lineHeight: 30, paddingHorizontal: 16, paddingTop: 4, marginBottom: 8 },
  body: { paddingHorizontal: 10 },
  star: { textAlign: 'center', textAlignVertical: 'center' },
};

const ACTIONS = [
  { label: 'Invite a friend', renderIcon: (p) => <InviteIcon {...p} />, onPress: noop },
  { label: 'Requests', renderIcon: (p) => <RequestsIcon {...p} />, onPress: noop },
];

// The list asks `starFor` for each entry's star, as the screen does; here it answers with a plain
// glyph at the entry's own star size (17px) in the frame text colour, so no star button is drawn.
const STARRED = new Map(FRIENDS.map((f) => [f.id, f.starred]));
function StaticStar({ starred, style, size }) {
  const { panel } = useFrameColours();
  return <Text style={[layout.star, style, { fontSize: size, color: panel.text }]}>{starred ? '★' : '☆'}</Text>;
}
function staticStar(id, _name, style, glyphStyle) {
  return <StaticStar starred={STARRED.get(id)} style={style} size={glyphStyle?.fontSize} />;
}

export default function NewFriendsPreview() {
  const colours = useFrameColours();
  const scriptFont = useScriptFont();
  return (
    <View style={layout.box} testID="new-friends-preview-box" pointerEvents="none">
      <View style={layout.full}>
        <NewPage preview testID="new-friends-preview">
          <Text numberOfLines={1} style={[layout.title, { color: colours.header.title, fontFamily: scriptFont }]}>Friends</Text>
          <UnderlineTabs tabs={TABS} activeId="list" onChange={noop} />
          <View style={layout.body}>
            <HeadingRow title="YOUR FRIENDS" actions={ACTIONS} />
            <FriendCardList friends={FRIENDS} selectedFriend={null} onFriendPress={noop} onDots={noop} starFor={staticStar} />
          </View>
        </NewPage>
      </View>
    </View>
  );
}

export { NewFriendsPreview };
