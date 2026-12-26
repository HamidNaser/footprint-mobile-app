/**
 * 082 T010 (FR-006, FR-011): the people circles of the Cards style -- photo, else the initial
 * (also when the photo fails), at most three with the viewer first, then "+N". No names.
 *
 * The initial is the app's own initial drawing (components/Avatar), handed the first word of the
 * name so it draws one letter, as the design asks ("their initial"); "?" when there is no name.
 * Kept in this folder (not shared with the Tree style) so the two styles can change apart.
 */
import React, { memo, useMemo, useState } from 'react';
import { Image, Text, View } from 'react-native';
import Avatar from '../../../Avatar';
import { visibleCircles } from '../../../../utils/placesTree';
import { CIRCLE, cardsLook } from './cardsLook';

const firstWord = (name) => String(name || '').trim().split(/\s+/)[0] || '';

const Face = memo(({ person, styles }) => {
  const [failed, setFailed] = useState(false);
  if (person.avatar && !failed) {
    return <Image source={{ uri: person.avatar }} style={styles.face} onError={() => setFailed(true)} />;
  }
  return <Avatar src={null} name={firstWord(person.name)} size={CIRCLE} />;
});

function CardsCircles({ people, themeName, testID }) {
  const { colours, styles } = cardsLook(themeName);
  const { shown, extra } = useMemo(() => visibleCircles(people), [people]);
  return (
    <View
      testID={testID}
      style={styles.circles}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {shown.map((person, i) => (
        <View
          key={person.userId || i}
          style={[styles.ring, i > 0 && styles.ringOverlap, { zIndex: shown.length - i + 1 }]}
        >
          <Face key={person.avatar || 'none'} person={person} styles={styles} />
        </View>
      ))}
      {extra > 0 ? (
        <View style={[styles.ring, shown.length > 0 && styles.ringOverlap]}>
          <View style={styles.more}>
            <Text style={[styles.moreText, { color: colours.text }]}>{`+${extra}`}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export default memo(CardsCircles);
