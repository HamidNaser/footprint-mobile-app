/**
 * 086 T023: New Home's picker preview (74 x 104; 084 contract section on `Preview`).
 *
 * The For You tab drawn at four times the size and scaled down: the script "Aqrava", the three
 * tabs (For You chosen), the "Coming up" heading and two memory cards, all through the real New
 * parts (`NewPage`, `UnderlineTabs`, `HeadingRow`, `Card`). Invented cards given as plain text,
 * with no pictures. It makes no request, sets no timer and reads no navigator, account, safe area
 * or network picture, so `NewHeader` is not used: the title is drawn from the same script font
 * (Family's preview, 088 T017, is the precedent). Colours come from `useFrameColours`.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { Card } from '../frame/Card';
import { HeadingRow } from '../frame/HeadingRow';
import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import { useScriptFont } from '../../theme/scriptFont';
import { HOME_COMING_UP, HOME_TABS } from './wording';

const BOX = { width: 74, height: 104 };
const SCALE = 4; // drawn 296 x 416, shown at a quarter
const FULL = { width: BOX.width * SCALE, height: BOX.height * SCALE };

const noop = () => {};

// Invented memories (no pictures).
const CARDS = [
  { id: 'c-1', who: 'Maya Hart', when: 'Today', text: 'A slow Sunday walk by the river with the kids.' },
  { id: 'c-2', who: 'Sami Hart', when: 'Yesterday', text: 'First snow of the year, and the garden went quiet.' },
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
  card: { marginBottom: 5, padding: 12 },
  who: { fontSize: 13, fontWeight: '700' },
  when: { fontSize: 11, opacity: 0.75, marginBottom: 6 },
  text: { fontSize: 13, lineHeight: 18 },
};

export default function NewHomePreview() {
  const colours = useFrameColours();
  const scriptFont = useScriptFont();
  const ink = colours.panel.text;
  return (
    <View style={layout.box} testID="new-home-preview-box" pointerEvents="none">
      <View style={layout.full}>
        <NewPage preview testID="new-home-preview">
          <Text numberOfLines={1} style={[layout.title, { color: colours.header.title, fontFamily: scriptFont }]}>Aqrava</Text>
          <UnderlineTabs tabs={HOME_TABS} activeId="foryou" onChange={noop} />
          <View style={layout.body}>
            <HeadingRow title={HOME_COMING_UP} />
            {CARDS.map((c) => (
              <Card key={c.id} style={layout.card}>
                <Text testID="new-home-preview-card" style={[layout.who, { color: ink }]}>{c.who}</Text>
                <Text style={[layout.when, { color: ink }]}>{c.when}</Text>
                <Text style={[layout.text, { color: ink }]}>{c.text}</Text>
              </Card>
            ))}
          </View>
        </NewPage>
      </View>
    </View>
  );
}

export { NewHomePreview };
