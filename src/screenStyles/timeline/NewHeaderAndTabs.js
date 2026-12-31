/**
 * 094 T011 (FR-003, FR-004, FR-023): New Timeline's header and tabs, the variant's `Header` and
 * `Tabs` parts (contract `TimelineVariant`: they take the current mode, `onChange` and
 * `navigation`). `TimelineScreen` draws them in place of today's "Timeline" title and mode switch,
 * under the same rule (only over the three lists, hidden on an open year or age page).
 *
 * - `TimelineHeader`: the frame's `NewHeader` titled "Timeline" in the blue script. The frame owns
 *   its items: the Events calendar opens Events, the bell does nothing (as Home's today), the
 *   picture opens Profile. `NewHeader` navigates through `useNavigation`, so `navigation` is not
 *   needed here; it is accepted for the contract's shape.
 * - `TimelineTabs`: the frame's `UnderlineTabs`, Generations / Same year / Same age in today's
 *   words, ids equal to `TimelineScreen`'s `TIMELINE_MODES` (written out here, as importing the
 *   screen would be circular), `onChange` given the tab's mode exactly as today's switch gives it.
 */
import React from 'react';

import { NewHeader } from '../frame/NewHeader';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import {
  TIMELINE_GENERATIONS_TAB_TEXT,
  TIMELINE_SAME_YEAR_TAB_TEXT,
  TIMELINE_SAME_AGE_TAB_TEXT,
} from '../../components/timeline/timelineWording';

export const TIMELINE_TABS = Object.freeze([
  Object.freeze({ id: 'generations', label: TIMELINE_GENERATIONS_TAB_TEXT }),
  Object.freeze({ id: 'sameYear', label: TIMELINE_SAME_YEAR_TAB_TEXT }),
  Object.freeze({ id: 'sameAge', label: TIMELINE_SAME_AGE_TAB_TEXT }),
]);

// eslint-disable-next-line no-unused-vars
export function TimelineHeader({ mode, onChange, navigation }) {
  return <NewHeader title="Timeline" />;
}

export function TimelineTabs({ mode, onChange }) {
  return <UnderlineTabs tabs={TIMELINE_TABS} activeId={mode} onChange={onChange} paleLine />;
}

export default { Header: TimelineHeader, Tabs: TimelineTabs };
