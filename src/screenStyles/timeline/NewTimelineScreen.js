/**
 * 094 T012 (FR-001, FR-005; 084 `phone-plug-in.md`, 094 `timeline-phone.md`): the New Timeline.
 *
 * Today's `TimelineScreen`, hooks and year pages, drawn with
 * - the New palette for the look and the cover colour (`newTimelinePalette`), applied to this
 *   screen only with `PaletteOverride`: Classic, and every other screen, keep today's palette;
 * - the New parts, through `TimelineVariantProvider`, which today's components read
 *   (`useTimelineVariant`); a key that is absent draws today's part there.
 *
 * `PARTS` holds the parts that need no colours and is one module-level object. `headingStyle`
 * needs the palette, so `NewTimelineParts` (inside the override) adds it from a `makeStyles`
 * cache, memoised on that one style object: the parts change only when the palette does (a new
 * look or cover), and the provider is never remounted, so the last-opened marks survive it.
 *
 * `CompareRow` joined in T013 and `noticeStyle` (built like `headingStyle`) in T017. `MediaTabs`
 * joined in T018.
 */
import React, { useMemo } from 'react';

import TimelineScreen from '../../screens/TimelineScreen';
import { TimelineVariantProvider } from '../../components/timeline/TimelineVariant';
import { useCoverColour } from '../../hooks/useCoverColour';
import { PaletteOverride, useLook } from '../../theme/LookProvider';
import { newTimelinePalette } from '../../theme/newTimelinePalette';
import { CompareRow } from './CompareRow';
import { FaceRow } from './FaceRow';
import { GenerationRow } from './GenerationRow';
import { MediaTabs } from './MediaTabs';
import { TimelineHeader, TimelineTabs } from './NewHeaderAndTabs';
import { useNewTimelineHeadingStyle } from './headingStyle';
import { useNewTimelineNoticeStyle } from './noticeStyle';

export const PARTS = Object.freeze({
  FaceRow,
  GenerationRow,
  CompareRow,
  MediaTabs,
  Header: TimelineHeader,
  Tabs: TimelineTabs,
});

function NewTimelineParts({ children }) {
  const headingStyle = useNewTimelineHeadingStyle();
  const noticeStyle = useNewTimelineNoticeStyle();
  const parts = useMemo(() => ({ ...PARTS, headingStyle, noticeStyle }), [headingStyle, noticeStyle]);
  return <TimelineVariantProvider parts={parts}>{children}</TimelineVariantProvider>;
}

export default function NewTimelineScreen(props) {
  const { look } = useLook();
  const cover = useCoverColour();
  return (
    <PaletteOverride palette={newTimelinePalette(look, cover)}>
      <NewTimelineParts>
        <TimelineScreen {...props} />
      </NewTimelineParts>
    </PaletteOverride>
  );
}

export { NewTimelineScreen };
