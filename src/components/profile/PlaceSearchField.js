/**
 * PlaceSearchField -- a place typeahead for the profile (037 T040, FR-030, FR-031).
 *
 * `value` and `onChange` are `{ placeKey, text } | null`. Picking a suggestion gives
 * `{ placeKey: key, text: "name, region, country" }`; typing without picking gives
 * `{ placeKey: null, text }` (kept and compared by similar spelling); an empty field gives null.
 * Searches are debounced and skipped under 2 characters. When the place list cannot be reached
 * the typed text is still kept, and a short note says the list is unavailable -- never "no places".
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { searchPlaces, placeDisplay, MIN_QUERY_LENGTH, MAX_QUERY_LENGTH } from '../../services/PlaceSearchService';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
import { makeStyles } from '../../theme/makeStyles';

export const SEARCH_DEBOUNCE_MS = 300;
export const PLACES_UNAVAILABLE_TEXT = "The list of places isn't available right now. What you type is kept.";

export default function PlaceSearchField({ label, placeholder, value, onChange, accessToken, testID }) {
  const styles = useStyles();
  const { look, palette } = useLook();
  const [text, setText] = useState(value?.text ?? '');
  const [places, setPlaces] = useState([]);
  const [unavailable, setUnavailable] = useState(false);
  const timer = useRef(null);
  const latest = useRef(0);

  useEffect(() => () => { clearTimeout(timer.current); latest.current += 1; }, []);

  // A saved value arriving after mount (the profile loads) shows in the field.
  // (Not when it is just our own trimmed echo, or a typed trailing space would vanish.)
  useEffect(() => { setText((current) => (current.trim() === (value?.text ?? '') ? current : (value?.text ?? ''))); }, [value?.text]);

  const handleChange = useCallback((next) => {
    setText(next);
    setPlaces([]);
    setUnavailable(false);
    clearTimeout(timer.current);
    latest.current += 1;
    const trimmed = next.trim();
    onChange(trimmed ? { placeKey: null, text: trimmed } : null);
    if (trimmed.length < MIN_QUERY_LENGTH || trimmed.length > MAX_QUERY_LENGTH) return;
    const mine = latest.current;
    timer.current = setTimeout(async () => {
      const result = await searchPlaces(trimmed, accessToken);
      if (mine !== latest.current) return;
      setPlaces(result.places);
      setUnavailable(result.unavailable);
    }, SEARCH_DEBOUNCE_MS);
  }, [onChange, accessToken]);

  const pick = (place) => {
    const display = placeDisplay(place);
    clearTimeout(timer.current);
    latest.current += 1;
    setText(display);
    setPlaces([]);
    onChange({ placeKey: place.key, text: display });
  };

  return (
    <View style={styles.wrap} testID={testID}>
      {!!label && <Text style={styles.label}>{label}</Text>}
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={handleChange}
        placeholder={placeholder}
        placeholderTextColor={placeholderColour({ look, palette })}
        autoCorrect={false}
        maxLength={200}
        accessibilityLabel={label}
      />
      {places.map((place) => (
        <TouchableOpacity key={place.key} testID="place-option" style={styles.option} onPress={() => pick(place)}>
          <Text style={styles.optionName}>{place.name}</Text>
          <Text style={styles.optionRest}>{[place.region, place.country].filter(Boolean).join(', ')}</Text>
        </TouchableOpacity>
      ))}
      {unavailable && <Text style={styles.note}>{PLACES_UNAVAILABLE_TEXT}</Text>}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  wrap: { marginBottom: 12 },
  label: { fontSize: 14, fontWeight: '600', color: p.textInk, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: p.lineSlate,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: p.textStrong,
    backgroundColor: p.surface,
  },
  option: { paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: p.lineSlateFaint, backgroundColor: p.surface },
  optionName: { fontSize: 15, fontWeight: '600', color: p.textInk },
  optionRest: { fontSize: 13, color: p.textSlateMuted, marginTop: 2 },
  note: { fontSize: 13, color: p.primaryText, marginTop: 6 },
}));
