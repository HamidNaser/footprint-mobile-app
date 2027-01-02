/**
 * 088 T017: New Family's picker preview (74 x 104; 084 contract section on `Preview`).
 *
 * The Branch tab drawn at four times the size and scaled down: the script "Family", the two tabs,
 * the heading row and two household cards (the first open, the second closed) with the line pieces,
 * all through the real New parts (`UnderlineTabs`, `HeadingRow`, `NewBranch`, `NewPersonRow`).
 * Invented people, given as plain data, with initials and no pictures. It makes no request, sets no
 * timer and reads no navigator, account, safe area or network picture, so `NewHeader` (which reads
 * the navigator and the account) is not used: the title is drawn from the same script font.
 *
 * 111 T012: optional `look` ('cards' A | 'open' B) draws the Branch in that design, with the Family
 * screen's plain "Your family" toolbar heading, for Settings' "Family tree style" rows. Without it
 * the Branch is drawn in design A (cards) under the "YOUR FAMILY" heading, with the large tabs.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { HeadingRow } from '../frame/HeadingRow';
import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import { useScriptFont } from '../../theme/scriptFont';
import NewBranch from './NewBranch';

const BOX = { width: 74, height: 104 };
const SCALE = 4; // drawn 296 x 416, shown at a quarter
const FULL = { width: BOX.width * SCALE, height: BOX.height * SCALE };

const TABS = [{ id: 'me', label: 'Branch' }, { id: 'members', label: 'Everyone' }];
const noop = () => {};

// Invented people (no pictures, so every circle shows initials).
const BRANCHES = [
  {
    id: 'p-1', name: 'Maya Hart', isMe: true, birthYear: 1985, linksDown: true,
    spouse: { id: 'p-2', name: 'Noor Hart', gender: 'male', birthYear: 1983 },
    children: [
      { id: 'p-3', name: 'Lina Hart', birthYear: 2012 },
      { id: 'p-4', name: 'Omar Hart', birthYear: 2015 },
    ],
  },
  { id: 'p-5', name: 'Sami Hart', birthYear: 1988, children: [] },
];

// What `NewBranch` reads, with nothing behind it: no handlers do anything, no star, no menu.
const MODEL = {
  tree: { branchData: { branches: BRANCHES, byWord: [] }, standInOwner: null, birthYears: new Map() },
  people: { selectedId: null, starFor: null, onChainCardPress: noop, onMemberPress: noop },
  everyone: { everyoneReload: 0 },
  menu: { open: noop },
};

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
  body: { paddingHorizontal: 12 },
};

export default function NewFamilyPreview({ look } = {}) {
  const colours = useFrameColours();
  const scriptFont = useScriptFont();
  return (
    <View style={layout.box} testID="new-family-preview-box" pointerEvents="none">
      <View style={layout.full}>
        <NewPage preview testID="new-family-preview">
          <Text numberOfLines={1} style={[layout.title, { color: colours.header.title, fontFamily: scriptFont }]}>Family</Text>
          <UnderlineTabs large tabs={TABS} activeId="me" onChange={noop} />
          <View style={layout.body}>
            {look ? <HeadingRow plain title="Your family" /> : <HeadingRow title="YOUR FAMILY" />}
            {look ? <NewBranch model={MODEL} look={look} /> : <NewBranch model={MODEL} />}
          </View>
        </NewPage>
      </View>
    </View>
  );
}

export { NewFamilyPreview };
