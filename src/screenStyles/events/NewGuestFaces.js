/**
 * 096 T004 (FR-012, FR-019): the guest faces on a New event card. Up to four guests, then "+N";
 * each is the app's own `Avatar` (26px) inside a 2px ring in the colour of that guest's answer
 * (`statusMeta`, as today's `GuestAvatarRow`), overlapping 8px, left-aligned. No guests: "No guests
 * yet", 11.5px quiet. "N going" is not drawn here; the card puts it beside the faces.
 */
import React from 'react';
import { View, Text } from 'react-native';

import Avatar from '../../components/Avatar';
import { statusMeta } from '../../data/eventsData';
import { useLook } from '../../theme/LookProvider';
import { useFrameColours } from '../frame/useFrameColours';

export const MAX_FACES = 4;
const FACE = 26;
const RING = 2;
const OVERLAP = 8;

export function NewGuestFaces({ guests = [] }) {
  const { palette } = useLook();
  const { te } = useFrameColours();
  const quiet = { fontSize: 11.5, color: te.quiet };

  if (!guests || guests.length === 0) {
    return <Text style={quiet}>No guests yet</Text>;
  }

  const shown = guests.slice(0, MAX_FACES);
  const extra = guests.length - shown.length;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {shown.map((g, i) => (
        <View
          key={g.id || i}
          testID="guest-face"
          style={{
            width: FACE,
            height: FACE,
            borderRadius: FACE / 2,
            borderWidth: RING,
            borderColor: statusMeta(g.status, palette).color,
            overflow: 'hidden',
            marginLeft: i === 0 ? 0 : -OVERLAP,
          }}
        >
          <Avatar src={g.avatar} name={g.name} size={FACE - RING * 2} />
        </View>
      ))}
      {extra > 0 && <Text style={{ ...quiet, marginLeft: 6 }}>{`+${extra}`}</Text>}
    </View>
  );
}

export default NewGuestFaces;
