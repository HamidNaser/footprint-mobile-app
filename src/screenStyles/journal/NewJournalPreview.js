/**
 * 090 T011: New Journal's picker preview (74 x 104; 084 contract section on `Preview`).
 *
 * My Journal drawn at four times the size and scaled down: the script "Journal", the two tabs
 * ("My Journal" chosen, "Untold Stories"; 102 T023, FR-022) and one real `JournalEntryCard` on the
 * premium `journalLook` path (102 T011) with an invented local memory that carries text only (no
 * pictures), with no sync badge and no reactions row. It makes no request, sets no timer and reads no navigator, account, safe area or network
 * picture, so `NewJournalHeader` (whose `NewHeader` reads the navigator and the account) is not
 * used: the title is drawn from the same script font, in the text colour (`panel.text`) the real
 * header gives `NewHeader` as `titleColour` (FR-004). Home's, Events' and Family's
 * previews are the precedent.
 */
import React, { useMemo } from 'react';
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

// 102 T023 (FR-022): the New Journal's own tab names (`NewJournalScreen`), with no count.
const TABS = [
  { id: 'today', label: 'My Journal' },
  { id: 'untold', label: 'Untold Stories' },
];

const USER = { id: 'pv-me', name: 'Maya Hart' };
const NOW = Date.UTC(2027, 3, 17, 12, 0, 0);

// One invented memory, saved on this phone, text only, with its own civil date for the premium
// card's header.
const ENTRIES = [
  {
    localId: 'pv-1', id: 'pv-1', userId: USER.id, visibility: 'family', syncStatus: 'synced', createdAt: NOW,
    date: '2027-04-17', datePrecision: 'day', time: '10:30',
    contentBlocks: [{ type: 'text', content: 'A slow Sunday walk by the river with the kids.' }],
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
  const journalLook = useMemo(() => ({ colours, kindColours: colours.kinds }), [colours]);
  return (
    <View style={layout.box} testID="new-journal-preview-box" pointerEvents="none">
      <View style={layout.full}>
        <NewPage preview testID="new-journal-preview">
          <Text numberOfLines={1} style={[layout.title, { color: colours.panel.text, fontFamily: scriptFont }]}>Journal</Text>
          <UnderlineTabs tabs={TABS} activeId="today" onChange={noop} quietBadge />
          <View style={layout.body}>
            {ENTRIES.map((entry) => (
              <JournalEntryCard
                key={entry.id}
                entry={entry}
                user={USER}
                currentUserId={USER.id}
                journalLook={journalLook}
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
