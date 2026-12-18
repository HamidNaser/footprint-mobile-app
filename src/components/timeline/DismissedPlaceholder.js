/**
 * 036 T016: `tl/HighlightList.js`'s own "Not for me · Undo" placeholder (033 T018), moved here
 * verbatim so a later list (Same year's own, Tasks 25/26, FR-020) can render the same thing for
 * a dismissal its own refetch has dropped entirely, without duplicating it. Pure move -- no
 * behaviour change; `HighlightList.js` still renders this for exactly the case its own header
 * describes.
 *
 * <p>
 * Shown for a dismissal whose highlight has left the caller's own list entirely -- there is no
 * row left mounted to hold it (by definition: if the row isn't in the list, there's no component
 * to render it). Same words, same two calls (`restoreCandidate`, then `onAfterWrite`) as the
 * row-local placeholder it stands in for. Ported from the web's own
 * `DismissedHighlightPlaceholder` (`LifelineYearPage.jsx`).
 * </p>
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { restoreCandidate } from '../../api/LifelineApi';
import {
  TIMELINE_NOT_FOR_ME_TEXT,
  TIMELINE_UNDO_TEXT,
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
} from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';

export default function DismissedPlaceholder({ dismissKey, onRestored, onAfterWrite }) {
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleUndo = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await restoreCandidate(dismissKey);
      onRestored(dismissKey);
      onAfterWrite?.();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [busy, dismissKey, onRestored, onAfterWrite]);

  return (
    <View testID="highlight-list-dismissed-placeholder">
      <View style={styles.dismissedRow}>
        <Text style={styles.dismissedText}>{TIMELINE_NOT_FOR_ME_TEXT}</Text>
        <TouchableOpacity
          onPress={handleUndo}
          accessibilityRole="button"
          accessibilityLabel={TIMELINE_UNDO_TEXT}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          testID="highlight-list-dismissed-undo"
        >
          <Text style={styles.undoText}>{TIMELINE_UNDO_TEXT}</Text>
        </TouchableOpacity>
      </View>
      {failed && (
        <Text style={styles.dismissedError} testID="highlight-list-dismissed-error">
          {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  dismissedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  dismissedText: {
    color: p.timelineMuted,
    fontSize: 13,
    fontStyle: 'italic',
  },
  undoText: {
    color: p.primaryText,
    fontSize: 13,
    fontWeight: '700',
  },
  dismissedError: {
    color: p.timelineDanger,
    fontSize: 12,
    marginTop: -2,
    marginBottom: 6,
  },
}));
