/**
 * ViewingBar -- the bar under the tabs while looking at someone else's family tree
 * (038 T010, FR-009, US4).
 *
 * "Viewing Name's family · as Name recorded it · shared as ..." with a "← Back" button
 * (or "← Back to First's family" once two or more hops deep) and a "My family" button that
 * jumps straight home.
 *
 * `sharedAsLabel` (`src/screens/privacyRows.js`, T007) already returns the full "shared as ..."
 * words -- this component does not add its own "shared as" prefix on top of it.
 *
 * It can also return nothing, and then the "shared as ..." part is **left out** rather than
 * interpolated: `sharedAs` is not known on the first frame of a `FamilyOf` mount, and never
 * becomes known when `family/of/{id}` fails -- where this bar is also the only way back, since
 * the stack hides its own header (T013). Saying "· undefined" on screen is the one outcome ruled
 * out; dropping the words costs nothing true, because whose family it is and that it is as they
 * recorded it are both still said.
 */

import React, { memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { sharedAsLabel } from '../../screens/privacyRows';
import { makeStyles } from '../../theme/makeStyles';

const ViewingBar = memo(({ ownerFirstName, sharedAs, backLabel, onBack, onHome }) => {
  const styles = useStyles();
  const sharedWords = sharedAsLabel(sharedAs);
  const viewingText =
    `Viewing ${ownerFirstName}'s family · as ${ownerFirstName} recorded it` +
    (sharedWords ? ` · ${sharedWords}` : '');
  const backWords = backLabel ? `← Back to ${backLabel}'s family` : '← Back';

  return (
    <View style={styles.bar}>
      <Text style={styles.text} testID="viewing-bar-text">
        {viewingText}
      </Text>
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.button}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={backWords}
          testID="viewing-bar-back"
        >
          <Text style={styles.buttonLabel} testID="viewing-bar-back-label">
            {backWords}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.button}
          onPress={onHome}
          accessibilityRole="button"
          accessibilityLabel="My family"
          testID="viewing-bar-home"
        >
          <Text style={styles.buttonLabel} testID="viewing-bar-home-label">
            My family
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
});

ViewingBar.displayName = 'ViewingBar';

const useStyles = makeStyles((p) => ({
  bar: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: p.background,
  },
  text: {
    fontSize: 13,
    color: p.textLabelSecondary,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  button: {
    paddingVertical: 4,
  },
  buttonLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: p.accentText,
  },
}));

export default ViewingBar;
