/**
 * 088 T012 fix: the form parts of the New full screens, shared by Invite, Add a relative and New Friends.
 * A field is drawn 34px high inside a touch area of at least 44 (the area focuses the input); a select opens its
 * list inline, below it, never in a window. Colours come from the frame and the theme only.
 */
import React, { useRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';

export const formLayout = {
  label: { fontSize: 11.5, fontWeight: '600', marginBottom: 3, marginTop: 8 },
  touch: { minHeight: 44, justifyContent: 'center' },
  box: { height: 34, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, justifyContent: 'center' },
  input: { fontSize: 13, padding: 0, height: 32 },
  fieldText: { fontSize: 13 },
  list: { borderWidth: 1, borderRadius: 9, overflow: 'hidden' },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  optionText: { fontSize: 12.5 },
};

export function Label({ children }) {
  const { panel } = useFrameColours();
  return <Text style={[formLayout.label, { color: panel.text }]}>{children}</Text>;
}

export function TextField({ testID, value, onChangeText, placeholder, ...rest }) {
  const { panel } = useFrameColours();
  const { look, palette } = useLook();
  const ref = useRef(null);
  return (
    <Pressable testID={`${testID}-area`} accessible={false} onPress={() => ref.current?.focus?.()} style={formLayout.touch}>
      <View style={[formLayout.box, { borderColor: panel.line, backgroundColor: palette.surface }]}>
        <TextInput
          ref={ref}
          testID={testID}
          style={[formLayout.input, { color: panel.text }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={placeholderColour({ look, palette })}
          accessibilityLabel={placeholder}
          {...rest}
        />
      </View>
    </Pressable>
  );
}

/** A field that opens its list below it. `options` is [{ value, label }]. */
export function InlineSelect({ fieldID, value, options, placeholder, open, onToggle, onPick, optionTestID, disabled = false }) {
  const { panel } = useFrameColours();
  const { palette } = useLook();
  const chosen = options.find((o) => o.value === value);
  return (
    <View>
      <Pressable
        testID={fieldID}
        accessibilityRole="button"
        accessibilityState={{ expanded: !!open, disabled }}
        disabled={disabled}
        onPress={onToggle}
        style={formLayout.touch}
      >
        <View style={[formLayout.box, { borderColor: panel.line, backgroundColor: palette.surface }]}>
          <Text style={[formLayout.fieldText, { color: panel.text }]}>{chosen ? chosen.label : placeholder}</Text>
        </View>
      </Pressable>
      {open && (
        <View style={[formLayout.list, { borderColor: panel.line, backgroundColor: palette.surface }]}>
          {options.map((o) => (
            <Pressable
              key={String(o.value)}
              testID={optionTestID(o.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: o.value === value }}
              onPress={() => onPick(o.value)}
              style={[formLayout.option, o.value === value && { backgroundColor: panel.selected }]}
            >
              <Text style={[formLayout.optionText, { color: panel.text }]}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
