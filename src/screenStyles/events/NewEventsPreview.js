/**
 * 096 T008: New Events' picker preview (74 x 104; 084 contract section on `Preview`).
 *
 * The My events tab drawn at four times the size and scaled down: the script "Events" with a
 * back arrow (no calendar), the three tabs (My events chosen) and two real `NewEventCard`s in
 * `preview` mode (the template icon, never a network picture) with invented events, one with
 * guests. It makes no request, sets no timer and reads no navigator, account, safe area or
 * network picture, so `NewHeader` (which reads the navigator and the account) is not used: the
 * title and back arrow are drawn from the same script font and colours. Family's, Friends' and
 * Timeline's previews are the precedent.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { EVENT_TABS } from '../../data/eventsData';
import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import { useScriptFont } from '../../theme/scriptFont';
import { NewEventCard } from './NewEventCard';

const BOX = { width: 74, height: 104 };
const SCALE = 4; // drawn 296 x 416, shown at a quarter
const FULL = { width: BOX.width * SCALE, height: BOX.height * SCALE };

const noop = () => {};

// Invented events (no pictures; `preview` draws the template icon).
const EVENTS = [
  {
    id: 'pv-1',
    tab: 'my',
    title: 'Spring dinner',
    date: '2027-04-17',
    location: { name: 'Lenexa' },
    templateId: 'birthday',
    rsvp: 'going',
    guests: [
      { id: 'pg-1', name: 'Maya Hart', status: 'going' },
      { id: 'pg-2', name: 'Sami Hart', status: 'going' },
      { id: 'pg-3', name: 'Noor Hart', status: 'maybe' },
    ],
  },
  {
    id: 'pv-2',
    tab: 'my',
    title: 'Garden picnic',
    date: '2027-06-05',
    location: { name: 'Amman' },
    templateId: 'birthday',
    guests: [],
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
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 4, marginBottom: 8 },
  back: { width: 32, height: 32, marginRight: 9, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 34, lineHeight: 30 },
  tabs: { paddingHorizontal: 10, marginBottom: 9 },
};

export default function NewEventsPreview() {
  const colours = useFrameColours();
  const scriptFont = useScriptFont();
  return (
    <View style={layout.box} testID="new-events-preview-box" pointerEvents="none">
      <View style={layout.full}>
        <NewPage preview testID="new-events-preview">
          <View style={layout.row}>
            <View style={layout.back}>
              <Ionicons name="arrow-back" size={24} color={colours.panel.text} />
            </View>
            <Text numberOfLines={1} style={[layout.title, { color: colours.header.title, fontFamily: scriptFont }]}>Events</Text>
          </View>
          <View style={layout.tabs}>
            <UnderlineTabs tabs={EVENT_TABS} activeId="my" onChange={noop} paleLine />
          </View>
          {EVENTS.map((event) => (
            <NewEventCard key={event.id} event={event} tab="my" onPress={noop} preview />
          ))}
        </NewPage>
      </View>
    </View>
  );
}

export { NewEventsPreview };
