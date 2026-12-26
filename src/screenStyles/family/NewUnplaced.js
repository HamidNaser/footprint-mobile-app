/**
 * 088 T016 (FR-020): "Family, connection not known yet" in the New look, and the line for a link
 * that could not be found. The conditions are Classic's `UnplacedCard`: nothing when nobody is
 * waiting; "Place in the tree" only for a person with an account (`onPlaceAccount`) or a box you
 * typed yourself (`onPlace`). Own family only (the caller decides).
 */
import React from 'react';
import { Text, View } from 'react-native';

import { Card } from '../frame/Card';
import { useFrameColours } from '../frame/useFrameColours';
import { NewPersonRow } from '../../components/newLook/NewPersonRow';
import { InlineButton } from '../../components/newLook/inlineKit';
import { displayName } from '../../components/family/households';

const TITLE = 'Family, connection not known yet';
const HINT = 'You know they are family. Place them in the tree when you know how.';

const layout = {
  card: { paddingVertical: 6, paddingHorizontal: 8, marginBottom: 5 },
  title: { fontSize: 13, fontWeight: '600' },
  hint: { fontSize: 11, opacity: 0.75, paddingBottom: 4 },
  place: { flexDirection: 'row', justifyContent: 'flex-end', paddingBottom: 4 },
  missing: { fontSize: 11, opacity: 0.75, textAlign: 'center', paddingVertical: 12 },
};

export default function NewUnplaced({ people, viewerId, onPlace, onPlaceAccount, linkMissing }) {
  const { panel } = useFrameColours();
  return (
    <>
      {people && people.length > 0 ? (
        <Card style={layout.card}>
          <View testID="unplaced-card">
            <Text accessibilityRole="header" style={[layout.title, { color: panel.text }]}>{TITLE}</Text>
            <Text style={[layout.hint, { color: panel.text }]}>{HINT}</Text>
            {people.map((p) => {
              const account = p.hasAccount === true;
              const mine = p.addedByHand === true && !!viewerId && p.ownerId === viewerId;
              return (
                <NewPersonRow
                  key={p.id}
                  name={p.name || ''}
                  displayName={displayName(p.name || '')}
                  uri={p.avatar ?? null}
                  lines={[p.addedByHand === true ? 'Added by hand, no account' : null]}
                >
                  {account || mine ? (
                    <View style={layout.place}>
                      <InlineButton
                        testID={`unplaced-place-${p.id}`}
                        label="Place in the tree"
                        accessibilityLabel={`Place ${p.name} in the tree`}
                        onPress={() => (account ? onPlaceAccount?.(p) : onPlace?.(p))}
                      />
                    </View>
                  ) : null}
                </NewPersonRow>
              );
            })}
          </View>
        </Card>
      ) : null}
      {linkMissing ? (
        <Text testID="unplaced-link-missing" style={[layout.missing, { color: panel.text }]}>
          Their connection could not be found right now. Try again later.
        </Text>
      ) : null}
    </>
  );
}
