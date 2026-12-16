import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useMediaDerivative } from '../../hooks/useMediaDerivative';
import { faceCrop } from './faceCrop';
import { makeStyles } from '../../theme/makeStyles';

/**
 * A square close-up of a face (feature 051's crop, see faceCrop.js). There is no face-crop
 * endpoint: the photo's display copy is positioned inside a clipped square so the face fills it.
 *
 * Props:
 *  - mediaId  the photo's media id; the hook finds the display copy and, with no address yet,
 *             watches for it at once (state 'idle' with no source starts the poller).
 *  - box      { x, y, w, h } fractions of the photo, 0..1. Absent: placeholder.
 *  - size     the tile's side in px (default 64).
 *  - accessibilityLabel  the label for the picture / placeholder.
 *  - style    extra style for the tile (e.g. a round border radius).
 *  - testID   default 'face-tile', on the tile in both states.
 *
 * The image stays invisible until its own natural size is known; the size is remembered with
 * the address it was read from and ignored for any other address. Nothing is stored beyond
 * component state.
 */
export default function FaceTile({ mediaId, box, size = 64, accessibilityLabel = '', style, testID = 'face-tile' }) {
  const styles = useStyles();
  const { src, state, onError } = useMediaDerivative({ mediaId }, { variant: 'display' });
  const [natural, setNatural] = useState(null); // { src, W, H }

  const tileStyle = [styles.tile, { width: size, height: size }, style];
  const showImage = !!mediaId && !!box && !!src && (state === 'ready' || state === 'idle');

  if (!showImage) {
    return <View style={tileStyle} testID={testID} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} />;
  }

  const known = natural && natural.src === src ? { W: natural.W, H: natural.H } : null;
  const crop = faceCrop(box, known);

  return (
    <View style={tileStyle} testID={testID} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <Image
        source={{ uri: src }}
        style={crop ? [styles.image, crop] : [styles.image, styles.hidden]}
        resizeMode="stretch"
        onError={onError}
        onLoad={(e) => {
          const s = e?.nativeEvent?.source;
          if (s) setNatural({ src, W: s.width, H: s.height });
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  tile: { backgroundColor: p.lineGrey, overflow: 'hidden' },
  image: { position: 'absolute' },
  hidden: { opacity: 0, width: '100%', height: '100%', left: 0, top: 0 },
}));
