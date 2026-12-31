/**
 * 094 T012: New Timeline's picker preview (74 x 104; 084 contract section on `Preview`).
 *
 * The Generations tab drawn at four times the size and scaled down: the script "Timeline", the
 * three tabs (Generations chosen), the "Whose story" faces, the "Travel to a year" heading and
 * three years on the rail, all through the real New parts (`UnderlineTabs`, `FaceRow`,
 * `GenerationRow`, `RailRow`) under the New palette. Invented people and years, given as plain
 * data: faces show initials, and the years' picture cells are plain empty slots (one year is
 * "Written, no photos"), so no picture is drawn. It makes no request, sets no timer and reads no
 * navigator, account, safe area or network picture, so `NewHeader` (which reads the navigator and
 * the account) is not used: the title is drawn from the same script font. Family's and Friends'
 * previews (088 T017, 092 T009) are the precedent.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import { useScriptFont } from '../../theme/scriptFont';
import { useCoverColour } from '../../hooks/useCoverColour';
import { PaletteOverride, useLook } from '../../theme/LookProvider';
import { newTimelinePalette } from '../../theme/newTimelinePalette';
import { TIMELINE_TRAVEL_TO_A_YEAR_TEXT } from '../../components/timeline/timelineWording';
import { FaceRow } from './FaceRow';
import { GenerationRow } from './GenerationRow';
import { RailRow } from './RailRow';
import { TIMELINE_TABS } from './NewHeaderAndTabs';
import { useNewTimelineHeadingStyle } from './headingStyle';

const BOX = { width: 74, height: 104 };
const SCALE = 4; // drawn 296 x 416, shown at a quarter
const FULL = { width: BOX.width * SCALE, height: BOX.height * SCALE };

const noop = () => {};

// Invented people (no pictures, so every face shows initials).
const STEPS = [
  { person: { personId: 'p-1', name: 'Maya Hart', isSelf: true, birthYear: 1985, avatar: null }, father: { name: 'Sami Hart' }, mother: { name: 'Noor Hart' } },
  { person: { personId: 'p-2', name: 'Sami Hart', birthYear: 1958, avatar: null }, father: { name: 'Omar Hart' }, mother: null },
  { person: { personId: 'p-3', name: 'Omar Hart', birthYear: 1931, deathYear: 1999, avatar: null }, father: null, mother: null },
];
const CHOSEN = [true, false, false];

// Invented years, newest first; the newest is the one last opened.
const YEARS = [
  { year: 2019, count: 6, cells: 3 },
  { year: 2014, count: 3, cells: 2 },
];
const WRITTEN = { year: 2009, momentCount: 1, previewMedia: [] };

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
  faces: { paddingHorizontal: 12, paddingTop: 6 },
  list: { paddingHorizontal: 16 },
  cells: { flexDirection: 'row', gap: 4 },
  cell: { flex: 1, height: 64, borderRadius: 8 },
};

/** A year's picture cells, as plain empty slots. */
function Slots({ count }) {
  const { te } = useFrameColours();
  return (
    <View style={layout.cells}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[layout.cell, { backgroundColor: te.emptySlot }]} />
      ))}
    </View>
  );
}

function PreviewBody() {
  const colours = useFrameColours();
  const scriptFont = useScriptFont();
  const headingStyle = useNewTimelineHeadingStyle();
  return (
    <NewPage preview testID="new-timeline-preview">
      <Text numberOfLines={1} style={[layout.title, { color: colours.header.title, fontFamily: scriptFont }]}>Timeline</Text>
      <UnderlineTabs tabs={TIMELINE_TABS} activeId="generations" onChange={noop} paleLine />
      <View style={layout.faces}>
        <FaceRow steps={STEPS} path={[]} canSwitch chosen={CHOSEN} showLifeYears captionPerson={STEPS[0].person} />
      </View>
      {/* The colour is the heading style's own (te.text), written here so the colour guard sees it. */}
      <Text style={[headingStyle, { color: colours.te.text }]}>{TIMELINE_TRAVEL_TO_A_YEAR_TEXT}</Text>
      <View style={layout.list}>
        {YEARS.map((y, index) => (
          <RailRow key={y.year} period={y.year} count={y.count} chosen={index === 0} isFirst={index === 0}>
            <Slots count={y.cells} />
          </RailRow>
        ))}
        <GenerationRow row={WRITTEN} isLast />
      </View>
    </NewPage>
  );
}

export default function NewTimelinePreview() {
  const { look } = useLook();
  const cover = useCoverColour();
  return (
    <View style={layout.box} testID="new-timeline-preview-box" pointerEvents="none">
      <View style={layout.full}>
        <PaletteOverride palette={newTimelinePalette(look, cover)}>
          <PreviewBody />
        </PaletteOverride>
      </View>
    </View>
  );
}

export { NewTimelinePreview };
