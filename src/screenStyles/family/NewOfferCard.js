/**
 * 088 T016 (FR-020): the offer cards in the New look. Same inputs and requests as Classic's
 * `FamilyOfferCards` (`useOfferCards` for which cards show and their names; `useOfferShare` for the
 * phases, counts, failures and requests), the same words and buttons, drawn with the frame's card,
 * rule and button styles. Never on someone else's family (the caller decides).
 */
import React from 'react';
import { Text, View } from 'react-native';

import { Card } from '../frame/Card';
import { useFrameColours } from '../frame/useFrameColours';
import { InlineButton } from '../../components/newLook/inlineKit';
import { useOfferCards } from '../../components/family/useOfferCards';
import { useOfferShare } from '../../components/family/useOfferShare';
import { refreshLocalMemories } from '../../services/FamilyOfferService';

const memories = (n) => (n === 1 ? '1 memory' : `${n} memories`);
const firstNameOf = (name) => (name || '').split(' ')[0] || 'this person';

const layout = {
  card: { paddingVertical: 6, paddingHorizontal: 8, marginBottom: 5, gap: 6 },
  text: { fontSize: 13, fontWeight: '600' },
  notice: { fontSize: 11.5, opacity: 0.75 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
};

function NewOfferCard({ offer, name, accessToken, onChoose, onShared, onEngaged, onDone }) {
  const { panel } = useFrameColours();
  const { phase, total, shared, failedIds, notice, unfinished, run, dismiss } = useOfferShare({
    offer, name, accessToken, onShared, onEngaged,
  });
  const words = (text) => <Text style={[layout.text, { color: panel.text }]}>{text}</Text>;
  const note = notice ? <Text style={[layout.notice, { color: panel.text }]}>{notice}</Text> : null;

  let body;
  if (phase === 'shared') {
    body = (
      <>
        {words(`Shared ${memories(shared)} with ${name}.`)}
        <View style={layout.actions}><InlineButton testID="family-offer-done" label="Done" onPress={onDone} /></View>
      </>
    );
  } else if (phase === 'dismissed') {
    body = (
      <>
        {words(`Card removed for good. You can still share from ${name}'s row.`)}
        <View style={layout.actions}><InlineButton testID="family-offer-ok" label="OK" onPress={onDone} /></View>
      </>
    );
  } else if (phase === 'problem') {
    const left = Math.max(total - shared, 0);
    const notShared = failedIds ? Math.min(failedIds.length + unfinished, left) : left;
    body = (
      <>
        {words(`Shared ${shared} of ${total} with ${name}. ${notShared} could not be shared.`)}
        {note}
        <View style={layout.actions}>
          <InlineButton primary testID="family-offer-retry" label="Try again" onPress={() => run(failedIds)} />
          <InlineButton testID="family-offer-close" label="Close" onPress={onDone} />
        </View>
      </>
    );
  } else {
    const busy = phase === 'busy';
    body = (
      <>
        {words(`${name} doesn't have ${memories(total)} you shared with Family.`)}
        {note}
        <View style={layout.actions}>
          {total > 0 ? (
            <InlineButton primary disabled={busy} testID="family-offer-share-all" label={busy ? 'Sharing…' : `Share all ${total}`} onPress={() => run(null)} />
          ) : null}
          <InlineButton disabled={busy} testID="family-offer-choose" label="Choose" onPress={() => onChoose?.(offer)} />
          <InlineButton disabled={busy} testID="family-offer-dismiss" label="No thanks" onPress={dismiss} />
        </View>
      </>
    );
  }
  return <Card style={layout.card}>{body}</Card>;
}

/** The cards the screen's offers call for, in Classic's order, each a fresh card per generation. */
export function NewOfferCards({ accessToken, offers, generations, hidden, reloadKey, onChoose, onDone }) {
  const { cards, names, setEngaged } = useOfferCards({ accessToken, offers, hidden, reloadKey });
  if (cards.length === 0) return null;
  return (
    <View testID="new-offer-cards">
      {cards.map((o) => {
        const person = names[o.personId];
        return (
          <NewOfferCard
            key={`offer-${o.personId}-${generations[o.personId] ?? 0}`}
            offer={o}
            name={firstNameOf(person.name?.trim() || 'Unknown')}
            accessToken={accessToken}
            onChoose={(offer) => onChoose?.(offer, person)}
            onShared={refreshLocalMemories}
            onEngaged={(snapshot) => setEngaged((e) => (
              (e[o.personId] ?? null) === snapshot || (snapshot && e[o.personId]) ? e : { ...e, [o.personId]: snapshot }
            ))}
            onDone={() => { setEngaged((e) => ({ ...e, [o.personId]: null })); onDone?.(o.personId); }}
          />
        );
      })}
    </View>
  );
}

export default NewOfferCards;
