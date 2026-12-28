/**
 * 090 T011: New Journal's picker preview (74 x 104; 084 contract section on `Preview`).
 *
 * The Today tab drawn at four times the size and scaled down: the script "Journal", the two tabs
 * (Today chosen) and two real `JournalEntryCard`s in the frame's colours (`frame`, T002) with
 * invented local memories that carry text only (no pictures), with no sync badge and no reactions
 * row. It makes no request, sets no timer and reads no navigator, account, safe area or network
 * picture, so `NewJournalHeader` (whose `NewHeader` reads the navigator and the account) is not
 * used: the title is drawn from the same script font and colours. Home's, Events' and Family's
 * previews are the precedent.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { JournalEntryCard } from '../../components/journal/JournalEntryCard';
import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import { useScriptFont } from '../../theme/scriptFont';

const BOX = { width: 74, height: 104 };
const SCALE = 4; // drawn 296 x 416, shown at a quarter
const FULL = { width: BOX.width * SCALE, height: BOX.height * SCALE };

const noop = () => {};

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'untold', label: 'Untold moments' },
];

const USER = { id: 'pv-me', name: 'Maya Hart' };
const NOW = Date.UTC(2027, 3, 17, 12, 0, 0);

// Invented memories, saved on this phone, text only.
const ENTRIES = [
  {
    localId: 'pv-1', id: 'pv-1', userId: USER.id, visibility: 'family', syncStatus: 'synced', createdAt: NOW,
    contentBlocks: [{ type: 'text', content: 'A slow Sunday walk by the river with the kids.' }],
  },
  {
    localId: 'pv-2', id: 'pv-2', userId: USER.id, visibility: 'private', syncStatus: 'synced', createdAt: NOW - 3600000,
    contentBlocks: [{ type: 'text', content: 'First snow of the year, and the garden went quiet.' }],
  },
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
  body: { paddingHorizontal: 10, paddingTop: 8 },
};

export default function NewJournalPreview() {
  const colours = useFrameColours();
  const scriptFont = useScriptFont();
  const frame = { colors: colours.panel.card, border: colours.panel.line };
  return (
    <View style={layout.box} testID="new-journal-preview-box" pointerEvents="none">
      <View style={layout.full}>
        <NewPage preview testID="new-journal-preview">
          <Text numberOfLines={1} style={[layout.title, { color: colours.header.title, fontFamily: scriptFont }]}>Journal</Text>
          <UnderlineTabs tabs={TABS} activeId="today" onChange={noop} />
          <View style={layout.body}>
            {ENTRIES.map((entry) => (
              <JournalEntryCard
                key={entry.id}
                entry={entry}
                user={USER}
                currentUserId={USER.id}
                frame={frame}
                showSyncStatus={false}
                showEngagement={false}
              />
            ))}
          </View>
        </NewPage>
      </View>
    </View>
  );
}

export { NewJournalPreview };
