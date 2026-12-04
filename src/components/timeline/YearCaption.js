/**
 * 033 T007: the year page's caption, **read-only form only** (FR-006, following `029`
 * FR-002-FR-005 -- see `contracts/lifeline-captions.md` in `specs/029-personal-timeline`).
 *
 * <p>
 * `caption` is the shape every `GET /lifeline/{personId}/year/{year}` answer carries:
 * `{ text?: string, source: 'auto'|'own'|'off' }`. The API omits `text` entirely (never a
 * literal `null`) for `off` and for an `auto` year with no life events or trips to summarise --
 * this component treats a missing, blank or whitespace-only `text` the same way regardless of
 * `source`, so a malformed answer fails toward "say nothing" rather than toward a blank, marked
 * line.
 * </p>
 *
 * <ul>
 *   <li><b>`auto`</b> with text: the app's own line, marked
 *   {@link TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT} ("From your highlights") so it never reads as
 *   if the owner wrote it.</li>
 *   <li><b>`own`</b> with text: the owner's own words, unmarked.</li>
 *   <li><b>`off`</b>, or no usable text, or a `source` this file does not recognise: nothing at
 *   all -- never an empty, marked line standing in for a caption that is not there.</li>
 * </ul>
 *
 * <p>
 * <b>`off` wins over any stray `text`.</b> The contract guarantees `off` never carries one, but
 * this still checks `source === 'off'` before looking at `text` at all: "turned off" is a fact
 * about the row, and should not depend on this file also policing which fields a server answer
 * is allowed to combine.
 * </p>
 *
 * <p>
 * <b>No write affordance of any kind, for anyone, at this stage.</b> FR-006 only requires "no
 * caption controls" for viewers who are not the owner; this component goes further and builds
 * none at all yet, for anyone -- "Add a caption", "Edit caption", "Turn off caption", the
 * 120-character editor and its visibility hint are T020's job. Until T020 lands, the owner sees
 * exactly what every other viewer sees.
 * </p>
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT } from './timelineWording';

const KNOWN_SOURCES = new Set(['auto', 'own']);

export default function YearCaption({ caption }) {
  if (!caption || caption.source === 'off') return null;
  if (!KNOWN_SOURCES.has(caption.source)) return null;

  const text = typeof caption.text === 'string' ? caption.text.trim() : '';
  if (!text) return null;

  return (
    <View style={styles.container} testID="year-caption">
      {caption.source === 'auto' && (
        <Text style={styles.badge} testID="year-caption-badge">
          {TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT}
        </Text>
      )}
      <Text style={styles.text} testID="year-caption-text">
        {caption.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 6,
    paddingHorizontal: 4,
  },
  badge: {
    color: '#8AA0BC',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  text: {
    color: '#C7D3E3',
    fontSize: 14,
  },
});
