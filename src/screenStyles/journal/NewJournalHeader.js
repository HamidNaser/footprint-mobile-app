/**
 * 090 T003 (FR-002, FR-005, FR-022): the New Journal header.
 *
 * A thin wrapper on the frame's `NewHeader` titled "Journal". The sync status and the cloud
 * button (both built by JournalScreen, as today) go in `extraItems`, before the frame's calendar
 * ("Events"), bell ("Notifications", `bellDot`) and picture ("My Profile"). Under 390 wide the
 * sync status moves to `below`, under the row; nothing is removed. No date control here.
 * 102 T008: the title is in the text colour; with no `syncStatus` (New's quiet header) nothing
 * is drawn for it.
 */
import React from 'react';
import { View, useWindowDimensions } from 'react-native';

import { NewHeader } from '../frame/NewHeader';
import { useFrameColours } from '../frame/useFrameColours';

const NARROW_WIDTH = 390;

const layout = {
  below: { paddingHorizontal: 16, marginBottom: 8 },
};

export default function NewJournalHeader({ syncStatus, cloudButton, bellDot = false }) {
  const { width } = useWindowDimensions();
  const narrow = width < NARROW_WIDTH;
  const colours = useFrameColours();

  return (
    <NewHeader
      title="Journal"
      titleColour={colours.panel.text}
      bellDot={bellDot}
      extraItems={(
        <>
          {narrow ? null : syncStatus}
          {cloudButton}
        </>
      )}
      below={narrow && syncStatus ? (
        <View testID="new-journal-header-below" style={layout.below}>{syncStatus}</View>
      ) : undefined}
    />
  );
}
