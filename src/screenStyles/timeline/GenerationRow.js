/**
 * 094 T007 (FR-010, FR-011, FR-013, US1-3, US1-4; research R3; brief "Generations cards"): one
 * Generations year in the New Timeline.
 *
 * T006's `RailRow` draws the rail, the pill (the year alone), the chip (`momentCount`, memories)
 * and the card; this file fills the card:
 * - up to three pictures (`DerivativeImage`, today's tile with every state) in three equal columns,
 *   64 high, corners 8, gap 4; unused columns are blank (no dashed box). No face mark and no count
 *   badge on them.
 * - no picture: one full-width slot, quill + "Written, no photos".
 * - exactly one picture that reports `unavailable`, `loadFailed` or `failed` through
 *   `onStateChange`: its slot widens to the card width. Only the container's style changes; the
 *   `DerivativeImage` keeps its element and key, so it is never remounted (a remount would restart
 *   its derivative poll). `renderFailed` draws today's words: "Photo unavailable" for anyone but
 *   the owner; for the owner today's `FailedTile` (reason, "Try again", "Download original", retry
 *   error). `pending` and `uploadFailed` keep their column; with two or three pictures each keeps
 *   its column with today's states.
 * testID `year-row-Y`, the label and the tap are exactly today's `YearList` row.
 */
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import DerivativeImage, { PHOTO_UNAVAILABLE } from '../../components/media/DerivativeImage';
import { FailedTile } from '../../components/media/FailedTile';
import { makeStyles } from '../../theme/makeStyles';
import { useFrameColours } from '../frame/useFrameColours';
import { RailRow } from './RailRow';
import { QuillIcon } from './icons';

export const WRITTEN_NO_PHOTOS = 'Written, no photos';

const COLUMNS = 3;
const CELL_HEIGHT = 64;
/** The states in which a year's only picture takes the whole card (research R3). */
const WIDE_STATES = new Set(['unavailable', 'loadFailed', 'failed']);

const layout = {
  cells: { flexDirection: 'row', gap: 4 },
  cell: { flex: 1, minWidth: 0, height: CELL_HEIGHT, borderRadius: 8, overflow: 'hidden' },
  wideCell: { flex: 1, minWidth: 0, minHeight: CELL_HEIGHT, borderRadius: 8, overflow: 'hidden', borderWidth: 1 },
  picture: { width: '100%', height: CELL_HEIGHT },
  widePicture: { width: '100%', minHeight: CELL_HEIGHT - 2 },
  slot: {
    flex: 1, minHeight: 44, borderRadius: 8, borderWidth: 1, paddingHorizontal: 12,
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  slotText: { flexShrink: 1, fontSize: 13 },
  failedPlate: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', paddingHorizontal: 6 },
};

// The non-owner "Photo unavailable" plate wears the same palette roles as DerivativeImage's own
// plate for `unavailable` / `loadFailed` (inside New they are mapped by the New palette), so the
// two "Photo unavailable" slots look alike.
const usePlateStyles = makeStyles((p) => ({
  plate: { backgroundColor: p.fillPlateOnPanel },
  plateText: { color: p.textSecondary, fontSize: 12, textAlign: 'center' },
}));

/** Today's label (`YearList`'s `YearRow`). */
const labelOf = (row) => `${row.year}, ${row.momentCount} ${row.momentCount === 1 ? 'memory' : 'memories'}`;

export function GenerationRow({ row, chosen = false, onSelectYear, isFirst = false, isLast = false }) {
  const { te } = useFrameColours();
  const plateStyles = usePlateStyles();
  const previews = (row.previewMedia || []).slice(0, COLUMNS);
  // The status of the picture in column 0, whatever the count: that DerivativeImage stays mounted
  // (keyed by column) and reports every change of its own status, so this always matches what it
  // shows now -- also after a refresh from three pictures to one. Not reset when its media changes:
  // a new media that settles into the same status sends no report, and the stored one is right.
  const [firstStatus, setFirstStatus] = useState(null);
  const wide = previews.length === 1 && WIDE_STATES.has(firstStatus);

  // Stable, so the memoised DerivativeImage is not re-rendered for nothing.
  const renderFailed = useCallback(
    ({ style, media, failureReason, tryAgain, retrying, retryError, hostTakesActions }) => (
      // `failureReason` is sent to the owner only, so its presence is the ownership signal (fails
      // closed, as DerivativeImage's own default does).
      failureReason ? (
        <FailedTile
          style={style}
          media={media}
          failureReason={failureReason}
          tryAgain={tryAgain}
          retrying={retrying}
          retryError={retryError}
          showActions={!hostTakesActions}
        />
      ) : (
        <View
          style={[layout.failedPlate, plateStyles.plate, style]}
          testID="media-failed"
          accessible
          accessibilityLabel={PHOTO_UNAVAILABLE}
        >
          <Text style={plateStyles.plateText}>{PHOTO_UNAVAILABLE}</Text>
        </View>
      )
    ),
    [plateStyles],
  );

  let content;
  if (previews.length === 0) {
    content = (
      <View
        testID={`year-${row.year}-written`}
        style={[layout.slot, { backgroundColor: te.emptySlot, borderColor: te.border }]}
      >
        <QuillIcon color={te.quiet} size={16} />
        <Text style={[layout.slotText, { color: te.quiet }]}>{WRITTEN_NO_PHOTOS}</Text>
      </View>
    );
  } else {
    content = (
      <View testID={`year-${row.year}-cells`} style={layout.cells}>
        {Array.from({ length: COLUMNS }, (_, index) => {
          const item = previews[index];
          if (wide && index > 0) return null;
          return (
            // Keyed by column, so widening changes only this View's style, never the image's identity.
            <View
              key={`cell-${index}`}
              testID={`year-${row.year}-cell-${index}`}
              style={wide
                ? [layout.wideCell, { backgroundColor: te.emptySlot, borderColor: te.border }]
                : layout.cell}
            >
              {item ? (
                <DerivativeImage
                  media={item}
                  style={wide ? layout.widePicture : layout.picture}
                  testID={`year-${row.year}-picture-${index}`}
                  renderFailed={renderFailed}
                  onStateChange={index === 0 ? setFirstStatus : undefined}
                />
              ) : null}
            </View>
          );
        })}
      </View>
    );
  }

  return (
    <RailRow
      period={row.year}
      count={row.momentCount}
      chosen={chosen}
      isFirst={isFirst}
      isLast={isLast}
      onPress={() => onSelectYear?.(row.year)}
      testID={`year-row-${row.year}`}
      accessibilityLabel={labelOf(row)}
    >
      {content}
    </RailRow>
  );
}

export default GenerationRow;
