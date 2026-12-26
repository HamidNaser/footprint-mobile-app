/**
 * JournalBackground -- feature 073-journal-looks (073 T010, FR-008, FR-012, US2 scenarios 3-5).
 *
 * The account's saved background picture, drawn **around** the Journal's entry cards -- in the
 * space above, below and between them -- never inside or on top of one. `children` (the list of
 * `JournalEntryCard`s, which stays solid per T009) is rendered exactly as given, as a normal
 * sibling in front of the picture; this file never reads or changes anything about the card
 * itself. A small pill names the saved journal type and background ("Classic · Fantasy" --
 * draft wording, not FR-bound), built from the two saved ids alone, so it still shows even when
 * the picture could not be found or drawn.
 *
 * Resolving the picture (research R5, verified at build 2026-12-19) lives in
 * `journalBackgrounds.js` -- the catalogue, the retired-id alias and the uploaded/made-journal
 * lookup were lifted out of this file unchanged in T013, so the new Journal look screen's
 * Background picker resolves an id exactly the way this does rather than keeping a second
 * catalogue that could drift. `useResolvedBackground` below is that logic; this file adds only
 * the drawing and the label. Since the final review (M1) the saved **pair** is resolved here the
 * same way too (`resolveBackgroundForType`), so the Journal and that screen's preview can never
 * show different pictures for one saved pair -- see the comment on `resolvedId` below.
 *
 * On any failure to show the picture -- an id that matches neither source, a failed list call,
 * offline, or the image itself failing to download -- this draws nothing (the screen's own
 * plain background shows through) but keeps the label, since the label reads only the saved
 * ids, never whether the picture loaded (FR-008). The closed journal and the phone's own
 * White/Dark theme machinery (`useLook`/`LookProvider`) are not touched by this file at all --
 * this component only reads the palette the same way every other screen does, for its own pill.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { makeStyles } from '../../theme/makeStyles';
import { displayTypeName, resolveBackgroundForType, useResolvedBackground } from './journalBackgrounds';

export function JournalBackground({ journalType, backgroundId, children }) {
  const styles = useStyles();
  const [imageFailed, setImageFailed] = useState(false);

  /**
   * The saved **pair**, resolved the one way (final review, M1).
   *
   * This used to resolve the raw `backgroundId` on its own while `JournalLookScreen` resolved
   * the pair through `resolveBackgroundForType` -- the rule `foot-print-web`'s own
   * `resolveBackground` applies. For a pair whose halves do not go together (the type changed on
   * one client and the background on another; an id from a journal type the web has since
   * dropped) that meant the Journal tab and the look screen's preview showed different pictures,
   * and Save on the look screen changed what the Journal drew although nothing was chosen. One
   * resolution, read by both, is what makes those agree -- with each other and with the website.
   *
   * An upload or a made journal belongs to no type and is handed back untouched, so nothing
   * about those two cases changes.
   */
  const resolvedId = useMemo(
    () => resolveBackgroundForType(backgroundId, journalType),
    [backgroundId, journalType],
  );

  const { name: backgroundName, uri: imageUri } = useResolvedBackground(resolvedId);

  // A new id gets a fresh chance to download: without this, one background whose picture failed
  // would leave every later choice drawn as "no picture" for the life of this component.
  useEffect(() => {
    setImageFailed(false);
  }, [resolvedId]);

  const typeName = displayTypeName(journalType);

  const showImage = !!imageUri && !imageFailed;
  const showLabel = !!typeName && !!backgroundId;

  return (
    <View style={styles.container}>
      {showImage && (
        <Image
          testID="journal-background-image"
          source={{ uri: imageUri }}
          style={[StyleSheet.absoluteFill, styles.image]}
          resizeMode="cover"
          onError={() => setImageFailed(true)}
        />
      )}
      {showLabel && (
        // I1 (fix round 1): purely informational, drawn over the top of the first card below it
        // -- `pointerEvents="none"` so it never intercepts a tap meant for that card (its own
        // Edit/pencil button sits in the same corner), letting the touch fall through to
        // whatever is actually underneath.
        <View style={styles.labelPill} testID="journal-background-label" pointerEvents="none">
          <Text style={styles.labelText} numberOfLines={1}>
            {`${typeName} · ${backgroundName}`}
          </Text>
        </View>
      )}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    position: 'relative',
  },
  image: {
    zIndex: 0,
  },
  labelPill: {
    position: 'absolute',
    top: 8,
    right: 12,
    zIndex: 2,
    backgroundColor: p.surface,
    borderColor: p.line,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: '70%',
  },
  labelText: {
    fontSize: 12,
    color: p.textSecondary,
  },
  content: {
    flex: 1,
    zIndex: 1,
  },
}));

export default JournalBackground;
