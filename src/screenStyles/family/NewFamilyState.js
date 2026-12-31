/** 088: a centred message in the New Family screen, with "Try again" when `onRetry` is given. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useFrameColours } from '../frame/useFrameColours';

const layout = {
  state: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16, gap: 10 },
  stateText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  hint: { fontSize: 11, opacity: 0.75, textAlign: 'center' },
  button: { minHeight: 44, minWidth: 44, paddingHorizontal: 18, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 12.5, fontWeight: '600' },
};

/** `hint` is a quieter second line; `action` ({ label, onPress, testID }) a button; `onRetry` is "Try again". */
export function NewFamilyState({ text, hint, action, onRetry, testID }) {
  const { panel } = useFrameColours();
  const button = onRetry ? { label: 'Try again', onPress: onRetry } : action;
  return (
    <View style={layout.state} testID={testID}>
      <Text style={[layout.stateText, { color: panel.text }]}>{text}</Text>
      {hint ? <Text style={[layout.hint, { color: panel.text }]}>{hint}</Text> : null}
      {button ? (
        <Pressable
          testID={button.testID}
          onPress={button.onPress}
          accessibilityRole="button"
          accessibilityLabel={button.label}
          style={[layout.button, { borderColor: panel.line, backgroundColor: panel.card[0] }]}
        >
          <Text style={[layout.buttonText, { color: panel.text }]}>{button.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
