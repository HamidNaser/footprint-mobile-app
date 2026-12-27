/**
 * 094 T018 (FR-017, FR-019): New Timeline's Photos / Map switch on the year and Same year pages,
 * the variant's `MediaTabs` part (`{tabs, activeId, onChange}`). It draws the frame's
 * `UnderlineTabs`, whose tabs carry the `tab` role. Only the switch changes: the media under it,
 * and the full-screen viewer, are today's.
 *
 * The frame names each tab `underline-tab-<id>`, so with ids `photos` and `map` the tabs are
 * `underline-tab-photos` / `underline-tab-map`. `testID` (optional) goes on a wrapper, so today's
 * switch id (`year-media-mode-toggle`, `same-year-photos-tabs`) stays findable.
 */
import React from 'react';
import { View } from 'react-native';

import { UnderlineTabs } from '../frame/UnderlineTabs';

const layout = { wrap: { minWidth: 150 } };

export function MediaTabs({ tabs, activeId, onChange, testID }) {
  return (
    <View style={layout.wrap} testID={testID}>
      <UnderlineTabs tabs={tabs} activeId={activeId} onChange={onChange} paleLine />
    </View>
  );
}

export default MediaTabs;
