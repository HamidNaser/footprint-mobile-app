/**
 * 088 T008: the small drawn pieces the three inline actions share, in the New look: a rule above the area,
 * text, a secondary and a primary button (radius 19, padding 8x18, 12.5px semibold), and an error line. Under
 * a row they draw with no sheet and no dim; inside Everyone's bottom sheet (`InlineSheetContext`, 126 T004)
 * they take the sheet's look. Colours come from the frame and the theme only.
 */
import React, { createContext, useContext } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import { useLook } from '../../theme/LookProvider';

const layout = {
  area: { borderTopWidth: 1, marginTop: 6, paddingTop: 6, gap: 6 },
  title: { fontSize: 13, fontWeight: '600' },
  text: { fontSize: 11.5 },
  buttonRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 3, flexWrap: 'wrap' },
  button: { borderRadius: 19, paddingVertical: 8, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  buttonText: { fontSize: 12.5, fontWeight: '600' },
  choice: { borderWidth: 1, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 10, minHeight: 44, justifyContent: 'center', gap: 2 },
  input: { borderWidth: 1, borderRadius: 9, minHeight: 44, paddingHorizontal: 10, fontSize: 13 },
};
export const inlineLayout = layout;

// 126 T004: inside the Everyone bottom sheet the follow-up steps take the sheet's look (FR-016).
// `NewPersonActions sheet` provides it; outside it every piece draws as before.
export const InlineSheetContext = createContext(false);
const sheetLayout = {
  choice: { borderRadius: 12, paddingVertical: 13 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600' },
  text: { fontSize: 13, lineHeight: 17 },
};

/**
 * The inline area. It nests no KeyboardAvoidingView: every host (the Family and Requests scroll
 * views) sets `automaticallyAdjustKeyboardInsets`, which keeps a focused field above the keyboard.
 */
export function InlineArea({ testID, children }) {
  const { panel } = useFrameColours();
  return <View testID={testID} style={[layout.area, { borderTopColor: panel.line }]}>{children}</View>;
}

export function InlineTitle({ children, testID }) {
  const { panel } = useFrameColours();
  const sheet = useContext(InlineSheetContext);
  return <Text testID={testID} style={[layout.title, sheet && sheetLayout.title, { color: panel.text }]}>{children}</Text>;
}

export function InlineText({ children, testID }) {
  const { panel } = useFrameColours();
  const { palette } = useLook();
  const sheet = useContext(InlineSheetContext);
  return <Text testID={testID} style={[layout.text, sheet && sheetLayout.text, { color: sheet ? palette.textSecondary : panel.text }]}>{children}</Text>;
}

export function InlineFailed({ children, testID }) {
  const { palette } = useLook();
  return <Text testID={testID} accessibilityRole="alert" style={[layout.text, { color: palette.dangerStrong }]}>{children}</Text>;
}

export function InlineButton({ label, onPress, primary = false, disabled = false, busy = false, testID, accessibilityLabel }) {
  const { panel } = useFrameColours();
  const { palette } = useLook();
  const fill = primary ? { backgroundColor: panel.strong, borderColor: panel.strong } : { backgroundColor: panel.card[0], borderColor: panel.line };
  const ink = primary ? palette.onPrimary : panel.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[layout.button, { borderWidth: 1 }, fill, disabled && { opacity: 0.5 }]}
    >
      {busy ? <ActivityIndicator testID={testID && `${testID}-busy`} color={ink} /> : <Text style={[layout.buttonText, { color: ink }]}>{label}</Text>}
    </Pressable>
  );
}

export function InlineChoice({ testID, onPress, disabled, selected, children, label }) {
  const { panel } = useFrameColours();
  const sheet = useContext(InlineSheetContext);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      onPress={onPress}
      style={[layout.choice, sheet && sheetLayout.choice, { borderColor: selected ? panel.strongEdge : panel.line, backgroundColor: selected ? panel.selected : panel.card[0] }]}
    >
      {children}
    </Pressable>
  );
}

/** A choice's title and its detail line (the same two lines in every step that draws choices). */
export function ChoiceTitle({ children }) {
  const { panel } = useFrameColours();
  const sheet = useContext(InlineSheetContext);
  return <Text style={[layout.title, sheet && sheetLayout.title, { color: panel.text }]}>{children}</Text>;
}

export function ChoiceDetail({ children }) {
  const { panel } = useFrameColours();
  const { palette } = useLook();
  const sheet = useContext(InlineSheetContext);
  return <Text style={[layout.text, sheet && sheetLayout.text, { color: sheet ? palette.textSecondary : panel.text }]}>{children}</Text>;
}
