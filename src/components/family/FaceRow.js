import React, { memo } from 'react';
import { View } from 'react-native';
import FamilyFace, { MIN_SIZE } from './FamilyFace';
import { faceIdOf } from './households';
import { makeStyles } from '../../theme/makeStyles';

/** At most this many faces on a closed household (FR-003). */
export const MAX_FACES = 5;
const OVERLAP = 16;

/**
 * 078 FR-003: a closed household's row of overlapped faces -- the first five people, in the
 * household's order, each ringed in the household colour.
 */
const FaceRow = memo(({ people, colour, size = MIN_SIZE }) => {
  const styles = useStyles();
  const shown = (people || []).slice(0, MAX_FACES);
  return (
    <View testID="household-faces" style={styles.row}>
      {shown.map((person, i) => (
        <FamilyFace
          key={`${faceIdOf(person)}-${i}`}
          id={faceIdOf(person)}
          name={person?.name || ''}
          photo={person?.avatar}
          size={size}
          ringColor={colour}
          style={i > 0 ? styles.overlap : null}
        />
      ))}
    </View>
  );
});

FaceRow.displayName = 'FaceRow';

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center' },
  overlap: { marginLeft: -OVERLAP },
}));

export default FaceRow;
