import React, { memo, useEffect, useState } from 'react';
import { Image, View, StyleSheet } from 'react-native';
import FACES from '../../../assets/family-faces';

/**
 * A person's face on Family (078): their photo, or a fixed hand-drawn face picked by a stable
 * hash of their id. Never letters or initials (the shared Avatar shows those, so it is not used).
 * The ring takes the household colour from the caller.
 */
export const MIN_SIZE = 48;
export const MAX_SIZE = 64;
const RING = 3;

/** Same id, same face, always. */
export function faceIndexFor(id) {
  const s = String(id ?? '');
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return hash % FACES.length;
}

const FamilyFace = memo(({ id, name = '', photo, size = 56, ringColor, style }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [photo]);

  const n = Number(size);
  const dim = Math.min(MAX_SIZE, Math.max(MIN_SIZE, Number.isFinite(n) ? n : 56));
  const inner = dim - RING * 2;
  const source = photo && !failed ? { uri: photo } : FACES[faceIndexFor(id)];

  return (
    <View
      testID="family-face"
      accessible
      accessibilityLabel={name}
      style={[
        styles.ring,
        { width: dim, height: dim, borderRadius: dim / 2, borderColor: ringColor },
        style,
      ]}
    >
      <Image
        source={source}
        onError={() => setFailed(true)}
        style={{ width: inner, height: inner, borderRadius: inner / 2 }}
      />
    </View>
  );
});

FamilyFace.displayName = 'FamilyFace';

const styles = StyleSheet.create({
  ring: { borderWidth: RING, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});

export default FamilyFace;
