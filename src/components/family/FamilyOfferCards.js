import React, { memo } from 'react';
import { View } from 'react-native';
import FamilyOfferCard from './FamilyOfferCard';
import { useOfferCards } from './useOfferCards';
import { refreshLocalMemories } from '../../services/FamilyOfferService';
import { makeStyles } from '../../theme/makeStyles';

const firstNameOf = (name) => (name || '').split(' ')[0] || 'this person';

/**
 * 066 FR-001: the offer cards, on the Family screen above whichever tab is showing. A card stays
 * until Done, Close or No thanks so the result of sharing can be read; then the offers are read
 * again and the card starts afresh (a new `generation` is a new card).
 */
const FamilyOfferCards = memo(({ accessToken, offers, generations, hidden, reloadKey, onChoose, onDone }) => {
  const styles = useStyles();
  const { cards, names, setEngaged } = useOfferCards({ accessToken, offers, hidden, reloadKey });
  if (cards.length === 0) return null;
  return (
    <View style={styles.offerCards}>
      {cards.map((o) => {
        const person = names[o.personId];
        return (
          <FamilyOfferCard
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
});

export default FamilyOfferCards;

const useStyles = makeStyles(() => ({
  offerCards: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
}));
