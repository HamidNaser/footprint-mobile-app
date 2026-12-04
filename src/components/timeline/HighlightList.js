/**
 * 033 T009: `HighlightList` -- the year page's default view (FR-011): the server's own
 * highlight picks, dispatched one row per kind, in the server's own order, the empty-year text
 * when there are none (prototype state `quiet`), and "and N more memories from <year>" below
 * them, only when N is above zero (FR-015).
 *
 * <p>
 * <b>No network call, no sorting, no grouping lives here.</b> `highlights` is rendered exactly
 * as given -- `029`'s own `LifelineYearPage.jsx` holds the same rule ("loaded with
 * `view=highlights`, so this is the server's own picks for the year, in the server's own
 * order -- never re-sorted or re-grouped here"), and FR-025 asks this phone component to match
 * it.
 * </p>
 *
 * <p>
 * <b>Display only.</b> This task's brief is explicit that star/Hide/"Not for me" (Tasks 17/18)
 * and the expand-to-read-memory control (Tasks 13/14) are not built here -- see `MomentRow.js`'s
 * own header for the same boundary, which this file's rows inherit by simply not wiring those
 * props through yet.
 * </p>
 *
 * <h3>Judgment call: dispatch mirrors the web's own, field for field</h3>
 * <p>
 * `highlight.kind === 'moment'` -&gt; `MomentRow`; failing that, `highlight.event?.type ===
 * 'trip'` -&gt; `TripRow`; anything else is a declared life event -&gt; `LifeEventRow`. This is
 * the same three-way read `timelineModel.js`'s own `momentsFromHighlights` (T003) already uses,
 * and the same one the web's `HighlightRow` (`LifelineYearPage.jsx`) uses -- one shape read two
 * ways in this file (here, and transitively through `galleryItemsFromMoments` inside each row)
 * rather than two different ideas of what a highlight looks like.
 * </p>
 *
 * <h3>Judgment call: the "reason" field's shape</h3>
 * <p>
 * The task brief allows treating a highlight's `reason` as an opaque label; reading the web's
 * own fixtures (`LifelineYearPage.highlights.test.jsx`, read with `git show
 * origin/main:...`, never edited) found it is not opaque at all -- it is
 * `{ kind: 'starred'|'story'|'first_visit'|'trip'|'life_event'|'gathering'|'none', peopleCount,
 * dismissKey, ... }`, the same shape on both clients (FR-025). `MomentRow.js`'s own exported
 * `reasonChipText` is where that vocabulary now lives on this client; Tasks 17/18 (dismiss
 * eligibility, keyed on `reason.kind === 'gathering' || reason.kind === 'trip'` plus
 * `reason.dismissKey`) can read it from there rather than re-deriving it.
 * </p>
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import MomentRow from './MomentRow';
import TripRow from './TripRow';
import LifeEventRow from './LifeEventRow';
import {
  timelineMoreMemoriesText,
  TIMELINE_HIGHLIGHTS_EMPTY_TEXT,
  TIMELINE_HIGHLIGHTS_EMPTY_HINT_TEXT,
} from './timelineWording';

/** A stable key per highlight: a moment's own id, a trip's own dismiss key, or (a declared life
 * event has neither) its position -- the same fallback chain the web's own `highlightKey` uses,
 * stable within one render of one server-ordered list, which is all a key needs to be here. */
function highlightKey(highlight, index) {
  return highlight?.moment?.entryId || highlight?.reason?.dismissKey || `h-${index}`;
}

export default function HighlightList({ highlights, moreCount, year }) {
  const list = highlights || [];
  const moreText = timelineMoreMemoriesText(moreCount, year);

  return (
    <View style={styles.container} testID="highlight-list">
      {list.length === 0 ? (
        <View style={styles.empty} testID="highlight-list-empty">
          <Text style={styles.emptyText}>{TIMELINE_HIGHLIGHTS_EMPTY_TEXT}</Text>
          <Text style={styles.emptyHint}>{TIMELINE_HIGHLIGHTS_EMPTY_HINT_TEXT}</Text>
        </View>
      ) : (
        <View style={styles.rows}>
          {list.map((highlight, index) => {
            const key = highlightKey(highlight, index);

            if (highlight?.kind === 'moment') {
              return <MomentRow key={key} moment={highlight.moment} reason={highlight.reason} />;
            }

            if (highlight?.event?.type === 'trip') {
              return <TripRow key={key} highlight={highlight} />;
            }

            return <LifeEventRow key={key} event={highlight?.event} />;
          })}
        </View>
      )}

      {/* FR-015: no offer at all once every memory is already shown (moreCount 0, or absent). */}
      {!!moreText && <Text style={styles.moreText}>{moreText}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  rows: {
    width: '100%',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
  },
  emptyText: {
    color: '#8AA0BC',
    fontSize: 14,
    textAlign: 'center',
  },
  emptyHint: {
    color: '#8AA0BC',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  moreText: {
    color: '#4361ee',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center',
  },
});
