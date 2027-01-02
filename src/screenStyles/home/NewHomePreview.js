/**
 * 086 T023: New Home's picker preview (74 x 104; 084 contract section on `Preview`).
 *
 * The For You tab drawn at four times the size and scaled down: the script "Aqrava", the three
 * tabs (For You chosen), the "Coming up" heading and a memory card, all through the real New
 * parts (`NewPage`, `UnderlineTabs`, `HeadingRow`), with no pictures. It makes no request, sets
 * no timer and reads no navigator, account, safe area or network picture, so `NewHeader` is not used: the title is drawn from the same script font
 * (Family's preview, 088 T017, is the precedent). Colours come from `useFrameColours`.
 *
 * 110 T014 (FR-019, US5-1, research R8): the title row also draws the header's calendar and bell
 * (`CalendarStarIcon` / `GoldBellIcon`, T008's brown outline icons) as plain icons, not buttons,
 * and the two plain text cards are replaced by one real `JournalEntryCard` on the premium
 * `journalLook` path, built the way `NewJournalPreview` builds its card: an invented text-only
 * memory, no sync badge, no reactions row and no handlers, so nothing inside it is tappable.
 */
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';

import { JournalEntryCard } from '../../components/journal/JournalEntryCard';
import { HeadingRow } from '../frame/HeadingRow';
import { CalendarStarIcon, GoldBellIcon } from '../frame/icons';
import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import { useScriptFont } from '../../theme/scriptFont';
import { HOME_COMING_UP, HOME_TABS } from './wording';

const BOX = { width: 74, height: 104 };
const SCALE = 4; // drawn 296 x 416, shown at a quarter
const FULL = { width: BOX.width * SCALE, height: BOX.height * SCALE };

const noop = () => {};

const USER = { id: 'pv-me', name: 'Maya Hart' };
const NOW = Date.UTC(2027, 3, 17, 12, 0, 0);

// One invented memory, saved on this phone, text only (no pictures), with its own civil date for
// the premium card's header.
const ENTRIES = [
  {
    localId: 'pv-home-1', id: 'pv-home-1', userId: USER.id, visibility: 'family', syncStatus: 'synced', createdAt: NOW,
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
  // The header's row (`NewHeader`): title on the left, calendar then bell on the right.
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 4, marginBottom: 8 },
  title: { flex: 1, fontSize: 34, lineHeight: 30 },
  icon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 10 },
};

export default function NewHomePreview() {
  const colours = useFrameColours();
  const scriptFont = useScriptFont();
  const journalLook = useMemo(() => ({ colours, kindColours: colours.kinds }), [colours]);
  return (
    <View style={layout.box} testID="new-home-preview-box" pointerEvents="none">
      <View style={layout.full}>
        <NewPage preview testID="new-home-preview">
          <View style={layout.titleRow}>
            <Text numberOfLines={1} style={[layout.title, { color: colours.header.title, fontFamily: scriptFont }]}>Aqrava</Text>
            <View style={layout.icon}><CalendarStarIcon /></View>
            <View style={layout.icon}><GoldBellIcon /></View>
          </View>
          <UnderlineTabs tabs={HOME_TABS} activeId="foryou" onChange={noop} />
          <View style={layout.body}>
            <HeadingRow title={HOME_COMING_UP} />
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

export { NewHomePreview };
