/**
 * UnplacedCard (072 T018, screen 16, US5) -- "Family, connection not known yet": each person kept as
 * family with no place in the tree, listed apart. The card is not rendered when nobody is waiting (US5.3).
 *
 * "Place in the tree" is offered only where the viewer can act: a box they typed themselves (`onPlace`,
 * which opens the connection page) or a person with an account (`onPlaceAccount`, which leads to the
 * change-word flow on their link; the Hub cannot place an account person by PATCH). A box someone else
 * typed, and everything on someone else's family (`readOnly`), is listed with no button.
 */
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { makeStyles } from '../../theme/makeStyles';

const TITLE = 'Family, connection not known yet';
const HINT = 'You know they are family. Place them in the tree when you know how.';

const UnplacedCard = memo(({ people, viewerId, readOnly, onPlace, onPlaceAccount }) => {
  const styles = useStyles();
  if (!people || people.length === 0) return null;
  return (
    <View testID="unplaced-card" style={styles.card}>
      <Text style={styles.title}>{TITLE}</Text>
      <Text style={styles.hint}>{HINT}</Text>
      {people.map((p) => {
        const account = p.hasAccount === true;
        const mine = p.addedByHand === true && !!viewerId && p.ownerId === viewerId;
        const canPlace = !readOnly && (account || mine);
        return (
          <View key={p.id} style={styles.row}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{(p.name || '?').trim().charAt(0).toUpperCase()}</Text></View>
            <View style={styles.rowBody}>
              <Text style={styles.name}>{p.name}</Text>
              {p.addedByHand === true && <Text style={styles.sub}>Added by hand, no account</Text>}
              {canPlace && (
                <TouchableOpacity
                  testID={`unplaced-place-${p.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Place ${p.name} in the tree`}
                  style={styles.button}
                  onPress={() => (account ? onPlaceAccount?.(p) : onPlace?.(p))}
                >
                  <Text style={styles.buttonText}>Place in the tree</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
});

export default UnplacedCard;

const useStyles = makeStyles((p) => ({
  card: {
    margin: 16, padding: 16, borderRadius: 16, backgroundColor: p.card,
    borderWidth: 1, borderColor: p.line,
  },
  title: { fontSize: 16, fontWeight: '700', color: p.textStrong },
  hint: { fontSize: 13, color: p.textMuted, marginTop: 4, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 14 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: p.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: p.onPrimary, fontWeight: '700' },
  rowBody: { flex: 1 },
  name: { fontSize: 15, fontWeight: '600', color: p.textStrong },
  sub: { fontSize: 12, color: p.textMuted, marginTop: 2 },
  button: {
    alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18,
    borderWidth: 1, borderColor: p.primary,
  },
  buttonText: { fontSize: 14, fontWeight: '600', color: p.primaryText },
}));
