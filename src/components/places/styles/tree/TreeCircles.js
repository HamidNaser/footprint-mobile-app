/**
 * 082 T008 -- the people circles of the Tree style (FR-006, FR-011): the person's photo, else
 * (no photo, or it failed to load) their initial, as the app draws faces everywhere (Avatar, and
 * PlaceCard's Face). Viewer first, at most three, then "+N" -- `visibleCircles` decides. No name
 * and no relation is ever written.
 */
import React, { memo, useState } from 'react';
import { Image, Text, View } from 'react-native';
import Avatar from '../../../Avatar';
import { visibleCircles } from '../../../../utils/placesTree';
import { CIRCLE, treeLook } from './treeLook';

const firstWord = (name) => String(name || '').trim().split(/\s+/)[0] || '';

const Circle = memo(({ person, first, look, ring }) => {
  const { s } = treeLook(look);
  const [failed, setFailed] = useState(false);
  return (
    <View testID="tree-circle" style={[s.circle, { backgroundColor: ring }, !first && s.circleOverlap]}>
      {person.avatar && !failed ? (
        <Image source={{ uri: person.avatar }} style={s.face} onError={() => setFailed(true)} />
      ) : (
        <Avatar src={null} name={firstWord(person.name)} size={CIRCLE} />
      )}
    </View>
  );
});

/**
 * @param {Array} people ranked people (contributorsOf().people or a yearView's people)
 * @param {string} ring the colour behind the circles (keeps overlapping circles apart)
 */
function TreeCircles({ people, look, ring, testID, style }) {
  const { c, s } = treeLook(look);
  const { shown, extra } = visibleCircles(people);
  return (
    <View
      testID={testID}
      style={[s.circles, style]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {shown.map((person, i) => (
        <Circle key={person.userId || i} person={person} first={i === 0} look={look} ring={ring} />
      ))}
      {extra > 0 ? (
        <View testID="tree-circle-more" style={[s.circle, { backgroundColor: ring }, shown.length > 0 && s.circleOverlap]}>
          <View style={s.more}>
            <Text style={[s.moreText, { color: c.text }]}>+{extra}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export default memo(TreeCircles);
