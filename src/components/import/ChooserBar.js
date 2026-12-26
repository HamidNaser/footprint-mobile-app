import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

import { bigImportLine, isBigImport } from '../../utils/importWording';
import { makeStyles } from '../../theme/makeStyles';

/**
 * The bottom bar of every Choose photos level (feature 080, T035; contracts/ui-states.md, Phone,
 * "Bottom bar" and "Big import").
 *
 * <p>
 * "N chosen · Review" takes the person back to the Import screen, whose Review shows the choice
 * (FR-009). With nothing chosen it is shown but inert. From 1,000 chosen the big-import line sits
 * above it as text on the page, never a popup, and blocks nothing: there is no upper limit
 * (FR-012).
 * </p>
 */
const fmt = (count) => count.toLocaleString('en-US');

export default function ChooserBar({ count, onReview }) {
  const styles = useStyles();
  const empty = count === 0;
  return (
    <View style={styles.bar}>
      {isBigImport(count) && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{bigImportLine(count)}</Text>
        </View>
      )}
      <TouchableOpacity
        testID="chooser-review"
        style={[styles.button, empty && styles.buttonDisabled]}
        onPress={empty ? undefined : onReview}
        disabled={empty}
        accessibilityRole="button"
        accessibilityState={{ disabled: empty }}
      >
        <Text style={styles.buttonText}>{`${fmt(count)} chosen · Review`}</Text>
      </TouchableOpacity>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  bar: {
    paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, gap: 10, backgroundColor: p.surface,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.sheetHandle,
  },
  notice: { backgroundColor: p.noticeTint, borderRadius: 10, padding: 12 },
  noticeText: { fontSize: 14, lineHeight: 19, color: p.noticeText },
  button: { backgroundColor: p.storyPrimary, borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  buttonDisabled: { backgroundColor: p.primaryDisabled },
  buttonText: { color: p.onPrimary, fontSize: 16, fontWeight: '600' },
}));
