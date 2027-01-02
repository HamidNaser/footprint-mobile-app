/**
 * 111 T012 -- the Family section of the Screen styles picker: "Family tree style" (FR-019, FR-020;
 * research R7). It replaces Family's Classic/New `ScreenSection` (Family is always the New screen,
 * FR-021); other screens keep theirs.
 *
 * The page's "FAMILY SCREEN" heading, the title "Family tree style" with the line "Kept on this
 * phone" under it (111-Q1: the page's general text says choices follow you), then exactly two
 * `OptionRow`s with notes: A "Elegant family cards" ("Framed family groups") and B "Open family tree" ("Unframed
 * groups with separators"). Each draws a live preview, the real Branch (`NewBranch` with that
 * `look`) with invented people, in the page's 74 x 104 box, not touchable and hidden from screen
 * readers, as the page's other previews. No third or fallback choice.
 *
 * The page's pattern (ScreenSection): picking a row saves nothing; the one `UseButton` saves the
 * pick through `FamilyTreeStyleService.save(signed-in id, value)`, on this phone only (nothing goes
 * to the server). "✓ In use" and `accessibilityState.selected` come from `useFamilyTreeStyle()`, so
 * a mounted Family screen redraws at once. A failed save leaves the pick as it was and says which
 * style is kept.
 */
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../../context/AuthContext';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';
import {
  FAMILY_TREE_STYLES,
  FAMILY_TREE_STYLE_LABELS,
  DEFAULT_FAMILY_TREE_STYLE,
  FamilyTreeStyleService,
  useFamilyTreeStyle,
} from '../family/familyTreeStyle';
import NewFamilyPreview from '../family/NewFamilyPreview';
import { SCREEN_LABELS } from '../registry';
import OptionRow from './OptionRow';
import UseButton from './UseButton';
import { pickerBox, pickerText } from './ScreenSection';
import { usePickerLook } from './usePickerLook';

const SCREEN = 'family';

export default function FamilyTreeSection() {
  const { palette } = useLook();
  const styles = useStyles();
  const framed = usePickerLook();
  const { user } = useAuth();
  const ownerUserId = user?.id;
  const name = SCREEN_LABELS[SCREEN] ?? 'Family';

  // null until the pick is read: then nothing is marked in use and the button stays off.
  const inUse = useFamilyTreeStyle();
  // null = nothing picked yet: the row in use is the picked one.
  const [picked, setPicked] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const selected = picked ?? inUse;

  const onPick = useCallback((id) => {
    setPicked(id);
    setMessage(null);
  }, []);

  const onUse = useCallback(async () => {
    if (saving || !ownerUserId || !selected) return;
    const previous = inUse ?? DEFAULT_FAMILY_TREE_STYLE;
    setSaving(true);
    setMessage(null);
    try {
      await FamilyTreeStyleService.save(ownerUserId, selected);
      setPicked(null);
    } catch {
      setMessage(`Your choice could not be saved. ${name} keeps the ${FAMILY_TREE_STYLE_LABELS[previous].title} style. Please try again.`);
    } finally {
      setSaving(false);
    }
  }, [saving, ownerUserId, inUse, selected, name]);

  const boxColours = { borderColor: framed.previewLine, backgroundColor: framed.previewFill };

  return (
    <View style={styles.section}>
      <Text style={[pickerText.heading, { color: framed.text }]}>{`${name} SCREEN`.toUpperCase()}</Text>
      <Text accessibilityRole="header" style={[pickerText.description, styles.title, { color: framed.text }]}>Family tree style</Text>
      {/* 111-Q1 (option A): the page says choices follow you to other devices; this one does not. */}
      <Text style={[pickerText.description, { color: framed.text }]}>Kept on this phone</Text>
      {FAMILY_TREE_STYLES.map((id) => (
        <OptionRow
          key={id}
          rowTestID={`screen-styles-${SCREEN}-option-${id}`}
          inUseTestID={`screen-styles-${SCREEN}-in-use-${id}`}
          label={FAMILY_TREE_STYLE_LABELS[id].title}
          note={FAMILY_TREE_STYLE_LABELS[id].subtitle}
          selected={selected === id}
          inUse={inUse === id}
          onPress={() => onPick(id)}
          preview={(
            <View
              testID={`screen-styles-${SCREEN}-preview-${id}`}
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[pickerBox, boxColours]}
            >
              <NewFamilyPreview look={id} />
            </View>
          )}
          framed={framed}
        />
      ))}
      {!!message && (
        <View testID={`screen-styles-${SCREEN}-message`} style={styles.message}>
          <Ionicons name="alert-circle-outline" size={18} color={palette.danger} />
          <Text style={styles.messageText}>{message}</Text>
        </View>
      )}
      <UseButton
        buttonTestID={`screen-styles-${SCREEN}-use`}
        onPress={onUse}
        saving={saving}
        disabled={!selected || selected === inUse || !ownerUserId}
        framed={framed}
      />
    </View>
  );
}

// As ScreenSection's section and message.
const useStyles = makeStyles((p) => ({
  section: {
    marginBottom: 20,
  },
  // The title sits close above its "Kept on this phone" line.
  title: {
    marginBottom: 2,
  },
  message: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 8,
    borderRadius: 12,
    backgroundColor: p.dangerTint,
  },
  messageText: {
    flex: 1,
    marginStart: 8,
    fontSize: 14,
    color: p.danger,
  },
}));
