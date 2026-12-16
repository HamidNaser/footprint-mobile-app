/** A two-button question, both buttons the same size and style, neither preselected (054 T019). */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import PrivacyQuestionFrame, { useChoiceStyles } from './PrivacyQuestionFrame';

export default function ChoiceQuestionScreen({ copy, onChoose, saving, error, onSignOut }) {
  const choiceStyles = useChoiceStyles();
  return (
    <PrivacyQuestionFrame title={copy.title} text={copy.text} error={error} onSignOut={onSignOut}>
      {[[copy.yes, true], [copy.no, false]].map(([label, value]) => (
        <TouchableOpacity
          key={label}
          style={choiceStyles.button}
          disabled={saving}
          onPress={() => onChoose(value)}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          <Text style={choiceStyles.buttonText}>{label}</Text>
        </TouchableOpacity>
      ))}
    </PrivacyQuestionFrame>
  );
}
