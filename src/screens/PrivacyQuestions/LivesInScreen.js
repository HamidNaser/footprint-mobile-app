/** "Which state or country do you live in?": a searchable list, nothing preselected (054 T019). */
import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import PrivacyQuestionFrame, { useChoiceStyles } from './PrivacyQuestionFrame';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
import { makeStyles } from '../../theme/makeStyles';
import { LIVES_IN, CONTINUE, LOAD_FAILED } from './wording';
import { getPlaces } from '../../services/PrivacyChoicesService';

export default function LivesInScreen({ accessToken, onSave, saving, error, onSignOut }) {
  const styles = useStyles();
  const { look, palette } = useLook();
  const choiceStyles = useChoiceStyles();
  const [places, setPlaces] = useState([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    let live = true;
    getPlaces(accessToken)
      .then((list) => { if (live) setPlaces(Array.isArray(list) ? list : []); })
      .catch(() => { if (live) setLoadFailed(true); });
    return () => { live = false; };
  }, [accessToken]);

  const q = query.trim().toLowerCase();
  const shown = q ? places.filter((p) => p.name.toLowerCase().includes(q)) : places;

  return (
    <PrivacyQuestionFrame title={LIVES_IN.title} text={LIVES_IN.text} error={error} onSignOut={onSignOut}>
      <TextInput
        style={styles.search}
        value={query}
        onChangeText={setQuery}
        placeholder="Search"
        placeholderTextColor={placeholderColour({ look, palette })}
        accessibilityLabel="Search"
        autoCorrect={false}
      />
      {loadFailed ? <Text style={styles.failed}>{LOAD_FAILED}</Text> : null}
      <View>
        {shown.map((p) => {
          const on = picked === p.code;
          return (
            <TouchableOpacity
              key={p.code}
              style={[styles.row, on && styles.rowOn]}
              onPress={() => setPicked(p.code)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={p.name}
            >
              <Text style={styles.rowText}>{p.name}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <TouchableOpacity
        style={[choiceStyles.button, (!picked || saving) && styles.disabled]}
        disabled={!picked || saving}
        onPress={() => onSave(picked)}
        accessibilityRole="button"
        accessibilityLabel={CONTINUE}
        accessibilityState={{ disabled: !picked || saving }}
      >
        <Text style={choiceStyles.buttonText}>{CONTINUE}</Text>
      </TouchableOpacity>
    </PrivacyQuestionFrame>
  );
}

const useStyles = makeStyles((p) => ({
  // 059: the field set no text colour (platform black); textStrong is that same black on White.
  search: { borderWidth: 1, borderColor: p.lineMid, color: p.textStrong, borderRadius: 8, padding: 10, fontSize: 16, marginBottom: 8 },
  row: { paddingVertical: 12, paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: p.lineInput },
  rowOn: { backgroundColor: p.selectedTintSoft },
  rowText: { fontSize: 16, color: p.textDeep },
  failed: { color: p.dangerDeep, marginVertical: 8 },
  disabled: { opacity: 0.4 },
}));
