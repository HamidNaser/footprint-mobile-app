/**
 * GuestAvatarRow — horizontal stack of guest avatars with a status ring,
 * plus an optional "+N" overflow bubble. Tapping the row calls onPress.
 */

import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { statusMeta } from '../../data/eventsData';
import SharedAvatar from '../Avatar';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

const Avatar = memo(({ guest, index }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const meta = statusMeta(guest.status, palette);
  return (
    <View
      style={[
        styles.avatarWrap,
        { borderColor: meta.color, marginLeft: index === 0 ? 0 : -10 },
      ]}
    >
      <SharedAvatar src={guest.avatar} name={guest.name} style={styles.avatar} />
    </View>
  );
});
Avatar.displayName = 'GuestAvatar';

const GuestAvatarRow = memo(({ guests = [], max = 5, onPress }) => {
  const styles = useStyles();
  const shown = guests.slice(0, max);
  const extra = guests.length - shown.length;

  const Wrapper = onPress ? TouchableOpacity : View;

  return (
    <Wrapper style={styles.row} onPress={onPress} activeOpacity={0.8}>
      {shown.map((g, i) => (
        <Avatar key={g.id || i} guest={g} index={i} />
      ))}
      {extra > 0 && (
        <View style={[styles.avatarWrap, styles.moreWrap, { marginLeft: -10 }]}>
          <Text style={styles.moreText}>+{extra}</Text>
        </View>
      )}
      {guests.length === 0 && <Text style={styles.emptyText}>No guests yet</Text>}
    </Wrapper>
  );
});

GuestAvatarRow.displayName = 'GuestAvatarRow';

const useStyles = makeStyles((p) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    backgroundColor: p.card,
    overflow: 'hidden',
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  moreWrap: {
    borderColor: p.lineSlateStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: p.avatarFill,
  },
  moreText: {
    fontSize: 12,
    fontWeight: '700',
    color: p.textSlateSecondary,
  },
  emptyText: {
    fontSize: 13,
    color: p.textEventMuted,
  },
}));

export default GuestAvatarRow;
