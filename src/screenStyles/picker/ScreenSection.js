/**
 * 084 T017 -- one screen's section of the Screen styles picker.
 *
 * Heading "<NAME> SCREEN", a Classic row and a New row (the registry's `Preview`, drawn at
 * 74 x 104, not touchable and hidden from screen readers), "In use" on the row in use, and one
 * "Use this style" button. The section owns its picked, saving and message state, so saving one
 * screen never touches another. Picking saves nothing; the button calls
 * `ScreenStylesService.saveScreenStyle(owner, screen, picked)` for this screen only. A failed
 * save leaves the cache as it was and says which style is kept.
 *
 * A section is drawn only once a New screen is registered, so it always has the restyled look of
 * brief "Screen styles picker" (T019): heading 10.5px bold capitals, letter spacing .14em, 80%;
 * rows and button from `usePickerLook()`; preview boxes 74 x 104, 8px corners, 1px #0001 edge,
 * #f3f1ee (Dark: card); "Today's screen" 10px.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../../context/AuthContext';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';
import { ScreenStylesService } from '../../services/ScreenStylesService';
import { SCREEN_LABELS, getNewScreen } from '../registry';
import OptionRow from './OptionRow';
import UseButton from './UseButton';
import { usePickerLook } from './usePickerLook';

const BOX_WIDTH = 74;
const BOX_HEIGHT = 104;
const LABELS = { classic: 'Classic', new: 'New' };

export default function ScreenSection({ screen }) {
  const { palette } = useLook();
  const styles = useStyles();
  const framed = usePickerLook();
  const { user } = useAuth();
  const ownerUserId = user?.id;
  const name = SCREEN_LABELS[screen] ?? screen;
  const NewPreview = getNewScreen(screen)?.Preview;

  const [inUse, setInUse] = useState(() => ScreenStylesService.getCachedScreenStyle(ownerUserId, screen));
  // null = nothing picked yet: the row in use is the picked one.
  const [picked, setPicked] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    let alive = true;
    const sync = () => { if (alive) setInUse(ScreenStylesService.getCachedScreenStyle(ownerUserId, screen)); };
    sync();
    const unsubscribe = ScreenStylesService.addListener(sync);
    return () => { alive = false; unsubscribe(); };
  }, [ownerUserId, screen]);

  const selected = picked ?? inUse;

  const onPick = useCallback((id) => {
    setPicked(id);
    setMessage(null);
  }, []);

  const onUse = useCallback(async () => {
    if (saving || !ownerUserId) return;
    const previous = inUse;
    setSaving(true);
    setMessage(null);
    try {
      const saved = await ScreenStylesService.saveScreenStyle(ownerUserId, screen, selected);
      setInUse(saved);
      setPicked(null);
    } catch {
      setMessage(`Your choice could not be saved. ${name} keeps the ${LABELS[previous] ?? LABELS.classic} style. Please try again.`);
    } finally {
      setSaving(false);
    }
  }, [saving, ownerUserId, inUse, selected, screen, name]);

  const boxColours = { borderColor: framed.previewLine, backgroundColor: framed.previewFill };

  const row = (id, preview) => (
    <OptionRow
      rowTestID={`screen-styles-${screen}-option-${id}`}
      inUseTestID={`screen-styles-${screen}-in-use-${id}`}
      label={LABELS[id]}
      selected={selected === id}
      inUse={inUse === id}
      onPress={() => onPick(id)}
      preview={preview}
      framed={framed}
    />
  );

  return (
    <View style={styles.section}>
      <Text style={[pickerText.heading, { color: framed.text }]}>{`${name} SCREEN`.toUpperCase()}</Text>
      {row('classic', (
        <View testID={`screen-styles-${screen}-preview-classic`} style={[pickerBox, boxColours]}>
          <Text style={[pickerText.box, { color: framed.text }]}>Today's screen</Text>
        </View>
      ))}
      {row('new', (
        <View
          testID={`screen-styles-${screen}-preview-new`}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[pickerBox, boxColours]}
        >
          {NewPreview ? <NewPreview width={BOX_WIDTH} height={BOX_HEIGHT} /> : null}
        </View>
      ))}
      {!!message && (
        <View testID={`screen-styles-${screen}-message`} style={styles.message}>
          <Ionicons name="alert-circle-outline" size={18} color={palette.danger} />
          <Text style={styles.messageText}>{message}</Text>
        </View>
      )}
      <UseButton
        buttonTestID={`screen-styles-${screen}-use`}
        onPress={onUse}
        saving={saving}
        disabled={selected === inUse || !ownerUserId}
        framed={framed}
      />
    </View>
  );
}

// Restyled sizes, shared with the Places section (ScreenStylesScreen); colours are passed inline
// because they follow the cover (R8).
export const pickerText = {
  description: { fontSize: 12, lineHeight: 17, opacity: 0.72, marginBottom: 10 },
  heading: { fontSize: 10.5, fontWeight: '700', letterSpacing: 10.5 * 0.14, opacity: 0.8, marginBottom: 8 },
  box: { fontSize: 10, textAlign: 'center' },
};
export const pickerBox = {
  width: BOX_WIDTH,
  height: BOX_HEIGHT,
  borderRadius: 8,
  overflow: 'hidden',
  alignItems: 'center',
  justifyContent: 'center',
  borderWidth: 1,
};

const useStyles = makeStyles((p) => ({
  section: {
    marginBottom: 20,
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
    marginLeft: 8,
    fontSize: 14,
    color: p.danger,
  },
}));
